import { Router } from 'express';
import { isValidObjectId, type Types } from 'mongoose';
import { z } from 'zod';
import { classifyIssue } from '../classify/index.js';
import { cacheConfig as defaultCacheConfig, type CacheConfig } from '../config/index.js';
import type { GitHubClient } from '../github/client.js';
import { isGitHubAuthError, TokenRevokedError } from '../github/clientFor.js';
import { competitionFrom, mapIssueSearchItem, type GqlIssueCompetition, type RestIssueItem } from '../github/mappers.js';
import { ISSUE_COMPETITION_QUERY } from '../github/queries.js';
import { FetchCache } from '../models/FetchCache.js';
import { Issue } from '../models/Issue.js';

export interface IssuesRouterDeps {
  clientFor(userId: Types.ObjectId): Promise<GitHubClient>;
  markTokenRevoked(userId: Types.ObjectId): Promise<void>;
  cfg?: CacheConfig;
}

const PAGE_SIZE = 30;
const listSchema = z.object({ searchKey: z.string().min(1), page: z.coerce.number().int().min(1).max(100).default(1) });

/** What the client sees for an issue. */
export function issueSummary(i: InstanceType<typeof Issue> | Record<string, unknown>) {
  const doc = i as Record<string, any>; // any: accepts both lean objects and hydrated documents
  return {
    id: String(doc._id),
    number: doc.number,
    title: doc.title,
    url: doc.url,
    state: doc.state,
    labels: doc.labels ?? [],
    level: doc.level,
    tier: doc.tier,
    basePoints: doc.basePoints,
    difficultySource: doc.difficultySource,
    isDocsOnly: doc.isDocsOnly,
    commentsCount: doc.commentsCount,
    claimComments: doc.claimComments,
    linkedPrAttempts: doc.linkedPrAttempts,
    isAssigned: doc.isAssigned,
    createdAtGh: doc.createdAtGh,
    lastCheckedAt: doc.lastCheckedAt,
    repo: {
      fullName: doc.repo?.fullName,
      stars: doc.repo?.stars ?? 0,
      health: doc.repo?.health ?? null, // null until the repo's stats are fetched
      primaryLanguage: doc.repo?.primaryLanguage ?? null,
      isPractice: doc.repo?.isPractice ?? false,
    },
  };
}

export function issuesRouter(deps: IssuesRouterDeps): Router {
  const cfg = deps.cfg ?? defaultCacheConfig;
  const router = Router();

  /** v1 list for a search: newest open issues first. (Slice 7 replaces this with the level-aware feed.) */
  router.get('/', async (req, res) => {
    const parsed = listSchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: 'searchKey is required' });
    const cache = await FetchCache.findOne({ searchKey: parsed.data.searchKey }).lean();
    if (!cache?.repoIds?.length) return res.json({ issues: [], total: 0, page: 1, pageSize: PAGE_SIZE });
    const filter = { repoId: { $in: cache.repoIds }, state: 'open' as const };
    const [total, issues] = await Promise.all([
      Issue.countDocuments(filter),
      Issue.find(filter)
        .sort({ createdAtGh: -1 })
        .skip((parsed.data.page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean(),
    ]);
    res.json({ issues: issues.map(issueSummary), total, page: parsed.data.page, pageSize: PAGE_SIZE });
  });

  /** Live re-check of one issue (is it still open, unassigned, uncontested?). Rate-limited by a cooldown. */
  router.get('/:id/recheck', async (req, res) => {
    if (!isValidObjectId(req.params.id)) return res.status(404).json({ code: 'NOT_FOUND', error: 'Issue not found' });
    const issue = await Issue.findById(req.params.id);
    if (!issue) return res.status(404).json({ code: 'NOT_FOUND', error: 'Issue not found' });

    const cooldownMs = cfg.recheckCooldownMinutes * 60_000;
    if (issue.lastCheckedAt && Date.now() - issue.lastCheckedAt.getTime() < cooldownMs) return res.json({ ...issueSummary(issue), rechecked: false });

    const [owner, name] = (issue.repo?.fullName ?? '').split('/');
    try {
      const gh = await deps.clientFor(req.user!._id);
      const live = mapIssueSearchItem((await gh.getIssue(owner, name, issue.number)) as unknown as RestIssueItem);
      const comp = await gh.graphql<{ nodes: (GqlIssueCompetition | null)[] }>(ISSUE_COMPETITION_QUERY, { ids: [issue.nodeId] });
      const node = comp.nodes[0];
      const c = classifyIssue(
        { rawLabels: live.rawLabels, body: live.body, commentsCount: live.commentsCount },
        { stars: issue.repo?.stars ?? 0, isPractice: issue.repo?.isPractice ?? false },
      );
      Object.assign(issue, {
        title: live.title,
        body: live.body,
        state: live.state,
        rawLabels: live.rawLabels,
        commentsCount: live.commentsCount,
        isAssigned: live.isAssigned,
        labels: c.labels,
        complexity: c.complexity,
        level: c.level,
        tier: c.tier,
        difficultySource: c.difficultySource,
        isDocsOnly: c.isDocsOnly,
        basePoints: c.basePoints,
        lastCheckedAt: new Date(),
        ...(node ? { ...competitionFrom(node), competitionCheckedAt: new Date() } : {}),
      });
      await issue.save();
      res.json({ ...issueSummary(issue), rechecked: true });
    } catch (err) {
      if (err instanceof TokenRevokedError || isGitHubAuthError(err)) {
        await deps.markTokenRevoked(req.user!._id).catch(() => undefined);
        return res.status(401).json({ code: 'TOKEN_REVOKED', error: 'Your GitHub access was revoked or expired. Please sign in again.' });
      }
      if ((err as { status?: number }).status === 404) {
        await Issue.deleteOne({ _id: issue._id }); // deleted or transferred on GitHub
        return res.status(404).json({ code: 'GONE', error: 'This issue no longer exists on GitHub.' });
      }
      throw err;
    }
  });

  return router;
}
