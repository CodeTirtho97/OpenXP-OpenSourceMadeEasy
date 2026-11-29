import { Router, type Response } from 'express';
import { isValidObjectId, type Types } from 'mongoose';
import { z } from 'zod';
import { starterRepos } from '../config/index.js';
import { GitHubRateLimitError, type GitHubClient } from '../github/client.js';
import { isGitHubAuthError, TokenRevokedError } from '../github/clientFor.js';
import { PullRequest } from '../models/PullRequest.js';
import { Repo } from '../models/Repo.js';
import { limitsFor } from '../plans/plans.js';
import { consume } from '../plans/quota.js';
import { rescoreWithTier } from '../scoring/award.js';
import { claimCommit, CommitClaimError } from '../tracker/commitClaim.js';
import { resumeEntries, toLatex, toMarkdown } from '../tracker/export.js';
import { syncPullRequests } from '../tracker/prSync.js';
import { countOpenSourceContributions, gsocView, progressStats, saveGsoc, GSOC_CACHE_HOURS } from '../tracker/progress.js';

export interface PrsDeps {
  clientFor(userId: Types.ObjectId): Promise<GitHubClient>;
  markTokenRevoked(userId: Types.ObjectId): Promise<void>;
}

/** Maps GitHub failures to clear API errors (and ends the session's GitHub access on a revoked token). */
export async function githubFailure(res: Response, err: unknown, deps: PrsDeps, userId: Types.ObjectId) {
  if (err instanceof TokenRevokedError || isGitHubAuthError(err)) {
    await deps.markTokenRevoked(userId).catch(() => undefined);
    return res.status(401).json({ code: 'TOKEN_REVOKED', error: 'Your GitHub access was revoked or expired. Please sign in again.' });
  }
  if (err instanceof GitHubRateLimitError) return res.status(503).json({ code: 'GITHUB_RATE_LIMIT', error: err.message });
  throw err;
}

const patchSchema = z
  .object({
    resumeBullet: z.string().trim().min(1).max(300).optional(),
    tier: z.enum(['EASY', 'MEDIUM', 'HARD']).optional(),
  })
  .strict();

/** Pull requests: list, sync from GitHub, edit, claim a commit, resume export, GSoC meter and progress stats. */
export function prsRouter(deps: PrsDeps): Router {
  const router = Router();

  /** The user's pull requests, merged first, with the points breakdown (plan §11.6 tracker). */
  router.get('/prs', async (req, res) => {
    const prs = await PullRequest.find({ userId: req.user!._id }).sort({ mergedAt: -1, updatedAt: -1 }).lean();
    res.json({
      lastSyncAt: req.user!.lastPrSyncAt ?? null,
      prs: prs.map((p) => ({
        id: String(p._id),
        repoFullName: p.repoFullName,
        number: p.number,
        commitSha: p.commitSha ?? null,
        url: p.url,
        title: p.title,
        state: p.state,
        mergedAt: p.mergedAt ?? null,
        reviewState: p.reviewState ?? null,
        pointsAwarded: p.pointsAwarded,
        pointsBreakdown: p.pointsBreakdown ?? null,
        awarded: Boolean(p.awardedAt),
        scoring: p.scoring ?? null,
        verified: p.verified !== false,
        unclassified: Boolean(p.unclassified),
        tierChosen: Boolean(p.tierChosen),
        isDocsOnly: p.isDocsOnly,
        resumeBullet: p.resumeBullet ?? null,
        claimId: p.claimId ? String(p.claimId) : null,
      })),
    });
  });

  /** Manual sync (the Sync button); uses one of today's PR syncs. Sign-in also syncs, for free. */
  router.post('/prs/sync', async (req, res) => {
    const user = req.user!;
    const quota = await consume(user._id, 'prSyncs', limitsFor(req.plan!).prSyncsPerDay);
    if (!quota.allowed)
      return res.status(429).json({ code: 'QUOTA_EXCEEDED', feature: 'prSyncs', limit: quota.limit, used: quota.used, resetsAt: quota.resetsAt, error: "You've used today's PR syncs." });
    try {
      res.json(await syncPullRequests(user, await deps.clientFor(user._id)));
    } catch (err) {
      await githubFailure(res, err, deps, user._id);
    }
  });

  /** Edit the resume bullet, or pick the tier of an unclassified PR (once). */
  router.patch('/prs/:id', async (req, res) => {
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success || !isValidObjectId(req.params.id)) return res.status(400).json({ code: 'INVALID_INPUT', error: 'Invalid update' });
    const pr = await PullRequest.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!pr) return res.status(404).json({ code: 'NOT_FOUND', error: 'Pull request not found.' });

    if (parsed.data.tier) {
      const repoDoc = await Repo.findOne({ fullNameLower: pr.repoFullName.toLowerCase() }).select('stars isPractice').lean();
      const isPractice = starterRepos.some((s) => s.practice && s.fullName.toLowerCase() === pr.repoFullName.toLowerCase()) || Boolean(repoDoc?.isPractice);
      const r = await rescoreWithTier(pr._id, req.user!._id, parsed.data.tier, {
        fullName: pr.repoFullName,
        owner: pr.repoFullName.split('/')[0],
        stars: pr.starsAtMerge ?? repoDoc?.stars ?? 0,
        isPractice,
      });
      if (!r.ok) return res.status(409).json({ code: r.reason, error: r.reason === 'ALREADY_CHOSEN' ? 'The tier was already chosen.' : 'Only unclassified merged PRs can have their tier chosen.' });
    }
    if (parsed.data.resumeBullet) await PullRequest.updateOne({ _id: pr._id }, { $set: { resumeBullet: parsed.data.resumeBullet } });
    const fresh = await PullRequest.findById(pr._id).lean();
    res.json({ id: String(fresh!._id), resumeBullet: fresh!.resumeBullet, pointsAwarded: fresh!.pointsAwarded, pointsBreakdown: fresh!.pointsBreakdown, tierChosen: fresh!.tierChosen });
  });

  /** Merged by rebase or cherry-pick? Claim the commit instead (scored, marked unverified). */
  router.post('/prs/claim', async (req, res) => {
    const parsed = z.object({ commitUrl: z.string().min(1), issueId: z.string().optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: 'commitUrl is required' });
    try {
      res.status(201).json(await claimCommit(req.user!, await deps.clientFor(req.user!._id), parsed.data.commitUrl, parsed.data.issueId));
    } catch (err) {
      if (err instanceof CommitClaimError) return res.status(err.status).json({ code: err.code, error: err.message });
      await githubFailure(res, err, deps, req.user!._id);
    }
  });

  /** Resume export (plan §13.3). LaTeX is a Pro format. */
  router.get('/export/resume.:format', async (req, res) => {
    const format = req.params.format;
    if (format !== 'md' && format !== 'tex') return res.status(404).json({ code: 'NOT_FOUND', error: 'Use resume.md or resume.tex' });
    if (!limitsFor(req.plan!).resumeFormats.includes(format))
      return res.status(403).json({ code: 'PLAN_LIMIT', feature: 'resumeFormats', requiredPlan: 'pro', error: 'LaTeX export is a Pro feature.' });
    const entries = await resumeEntries(req.user!._id);
    res
      .type(format === 'md' ? 'text/markdown; charset=utf-8' : 'application/x-tex; charset=utf-8')
      .attachment(`openxp-resume.${format}`)
      .send(format === 'md' ? toMarkdown(entries) : toLatex(entries));
  });

  /** GSoC beginner meter (plan §13.4): cached 24h; a refresh uses one of today's meter refreshes. */
  router.get('/gsoc-meter', async (req, res) => {
    const user = req.user!;
    const cache = user.gsocCache?.fetchedAt ? { count: user.gsocCache.count ?? 0, fetchedAt: user.gsocCache.fetchedAt } : null;
    const fresh = cache && Date.now() - cache.fetchedAt.getTime() < GSOC_CACHE_HOURS * 3600 * 1000;
    if (cache && (fresh || req.query.refresh !== 'true')) return res.json(gsocView(cache));

    const quota = await consume(user._id, 'gsocRefreshes', limitsFor(req.plan!).gsocRefreshesPerDay);
    if (!quota.allowed) {
      if (cache) return res.json({ ...gsocView(cache), quotaExceeded: true });
      return res.status(429).json({ code: 'QUOTA_EXCEEDED', feature: 'gsocRefreshes', limit: quota.limit, used: quota.used, resetsAt: quota.resetsAt, error: "You've used today's meter refreshes." });
    }
    try {
      const count = await countOpenSourceContributions(await deps.clientFor(user._id), user.login);
      res.json(gsocView(await saveGsoc(user._id, count)));
    } catch (err) {
      await githubFailure(res, err, deps, user._id);
    }
  });

  /** Streak heatmap data (plan §13.5). */
  router.get('/progress', async (req, res) => {
    res.json(await progressStats(req.user!._id));
  });

  return router;
}
