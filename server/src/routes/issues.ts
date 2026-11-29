import { Router } from 'express';
import { isValidObjectId, type Types } from 'mongoose';
import { classifyIssue } from '../classify/index.js';
import { cacheConfig as defaultCacheConfig, type CacheConfig } from '../config/index.js';
import type { GitHubClient } from '../github/client.js';
import { isGitHubAuthError, TokenRevokedError } from '../github/clientFor.js';
import { competitionFrom, mapIssueSearchItem, type GqlIssueCompetition, type RestIssueItem } from '../github/mappers.js';
import { ISSUE_COMPETITION_QUERY } from '../github/queries.js';
import { feedParamsSchema } from '../feed/feedQuery.js';
import { getFeed, getPreview } from '../feed/feed.js';
import { Issue } from '../models/Issue.js';
import { workKinds } from '../suggest/interests.js';

const previewQuerySchema = feedParamsSchema.pick({ searchKey: true, minHealth: true });

export interface IssuesRouterDeps {
  clientFor(userId: Types.ObjectId): Promise<GitHubClient>;
  markTokenRevoked(userId: Types.ObjectId): Promise<void>;
  cfg?: CacheConfig;
}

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

/** The Explore feed and the live re-check of a single issue against GitHub. */
export function issuesRouter(deps: IssuesRouterDeps): Router {
  const cfg = deps.cfg ?? defaultCacheConfig;
  const router = Router();

  /** The level-aware feed: view filters + sort, all from MongoDB (never calls GitHub). */
  router.get('/', async (req, res) => {
    const parsed = feedParamsSchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: parsed.error.issues[0]?.message ?? 'Invalid filters' });
    res.json(await getFeed(parsed.data, req.user!, req.plan!, { cfg }));
  });

  /** A running fetch's funnel and a glimpse of raw finds, for this player (never calls GitHub). */
  router.get('/preview', async (req, res) => {
    const parsed = previewQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: 'Expected a searchKey' });
    res.json(await getPreview(parsed.data.searchKey, req.user!, { minHealth: parsed.data.minHealth }));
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
        work: workKinds({ labels: c.labels, rawLabels: live.rawLabels, isDocsOnly: c.isDocsOnly, title: live.title }),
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
