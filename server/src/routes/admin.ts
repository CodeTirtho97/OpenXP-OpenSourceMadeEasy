import { Router } from 'express';
import { z } from 'zod';
import type { Types } from 'mongoose';
import type { AppConfig } from '../appConfig.js';
import type { GitHubClient } from '../github/client.js';
import { Claim } from '../models/Claim.js';
import { PullRequest } from '../models/PullRequest.js';
import { UsageCounter } from '../models/UsageCounter.js';
import { controlData } from '../monitor/control.js';
import { CLEAR_TARGETS, clearStorage, JobsRunningError, storageOverview } from '../monitor/storage.js';
import { User } from '../models/User.js';
import { effectivePlan } from '../plans/plans.js';
import { utcDay } from '../plans/quota.js';

const grantSchema = z
  .object({
    plan: z.enum(['free', 'pro']),
    /** ISO date; omitted or null = no expiry. */
    expiresAt: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .strict();

const clearSchema = z.object({ target: z.enum(CLEAR_TARGETS) }).strict();

/** What the control center needs from the running app. */
export interface AdminDeps {
  version: string;
  startedAt: number;
  /** The in-process search job runner */
  jobs: () => { active: number; queued: number } | null;
  clientFor: (userId: Types.ObjectId | string) => Promise<GitHubClient>;
}

const OPEN_CLAIM_STATES = ['WATCHING', 'COMMENTED', 'ASSIGNED', 'PR_OPEN', 'CHANGES_REQUESTED'];

/** Admin-only API: the control center, the player list and granting or removing Pro. */
export function adminRouter(cfg: AppConfig, deps: AdminDeps): Router {
  const router = Router();
  let clearing = false; // one clear at a time (a double click must not run two)

  /** The control center: system checks, today so far, the daily log, incidents and player totals. Read-only. ?fresh=1 rebuilds it. */
  router.get('/control', async (req, res) => {
    const fresh = req.query.fresh === '1';
    const data = await controlData(
      { config: cfg, version: deps.version, startedAt: deps.startedAt, jobs: deps.jobs(), github: () => deps.clientFor(req.user!._id) },
      fresh,
    );
    res.json(data);
  });

  router.get('/users', async (_req, res) => {
    const users = await User.find().sort({ createdAt: -1 }).limit(500).lean();
    const usage = await UsageCounter.find({ day: utcDay(), userId: { $in: users.map((u) => u._id) } }).lean();
    const usageById = new Map(usage.map((u) => [String(u.userId), u.counters]));
    const ids = users.map((u) => u._id);
    const [merged, open] = await Promise.all([
      PullRequest.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { userId: { $in: ids }, state: 'MERGED' } }, { $group: { _id: '$userId', n: { $sum: 1 } } }]),
      Claim.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { userId: { $in: ids }, state: { $in: OPEN_CLAIM_STATES } } }, { $group: { _id: '$userId', n: { $sum: 1 } } }]),
    ]);
    const mergedById = new Map(merged.map((m) => [String(m._id), m.n]));
    const openById = new Map(open.map((m) => [String(m._id), m.n]));
    res.json({
      users: users.map((u) => ({
        githubId: u.githubId,
        login: u.login,
        avatarUrl: u.avatarUrl,
        plan: effectivePlan(u, cfg.adminIds),
        storedPlan: u.plan,
        planExpiresAt: u.planExpiresAt ?? null,
        level: u.level,
        totalPoints: u.totalPoints,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt ?? null,
        lastPrSyncAt: u.lastPrSyncAt ?? null,
        githubAccessOk: !u.tokenInvalid,
        merges: mergedById.get(String(u._id)) ?? 0,
        openClaims: openById.get(String(u._id)) ?? 0,
        usageToday: {
          freshFetches: usageById.get(String(u._id))?.freshFetches ?? 0,
          prSyncs: usageById.get(String(u._id))?.prSyncs ?? 0,
          gsocRefreshes: usageById.get(String(u._id))?.gsocRefreshes ?? 0,
        },
      })),
    });
  });

  /** How full the database is, and how much of each clearable kind of data it holds. */
  router.get('/storage', async (_req, res) => {
    res.json(await storageOverview());
  });

  /** Clears the search cache, stored repos and issues, or the incident log. Player data is never touched. */
  router.post('/storage/clear', async (req, res) => {
    const parsed = clearSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: `Expected { target: ${CLEAR_TARGETS.map((t) => `"${t}"`).join(' | ')} }` });
    if (clearing) return res.status(409).json({ code: 'BUSY', error: 'Another clear is still running.' });
    clearing = true;
    try {
      const j = deps.jobs();
      const removed = await clearStorage(parsed.data.target, (j?.active ?? 0) + (j?.queued ?? 0));
      console.info(`[admin] ${req.user!.login} cleared ${parsed.data.target}: ${JSON.stringify(removed)}`);
      res.json({ target: parsed.data.target, removed, storage: await storageOverview() });
    } catch (err) {
      if (err instanceof JobsRunningError) return res.status(409).json({ code: 'JOBS_RUNNING', error: err.message });
      throw err;
    } finally {
      clearing = false;
    }
  });

  /** Manual Pro grants (until billing exists). Admin status itself can't be granted here. */
  router.post('/users/:githubId/plan', async (req, res) => {
    const githubId = Number(req.params.githubId);
    const parsed = grantSchema.safeParse(req.body);
    if (!Number.isInteger(githubId) || !parsed.success)
      return res.status(400).json({ code: 'INVALID_INPUT', error: 'Expected { plan: "free" | "pro", expiresAt?: ISO date | null }' });

    const { plan, expiresAt } = parsed.data;
    const update = plan === 'pro' && expiresAt ? { $set: { plan, planExpiresAt: new Date(expiresAt) } } : { $set: { plan }, $unset: { planExpiresAt: 1 } };
    const user = await User.findOneAndUpdate({ githubId }, update, { returnDocument: 'after' });
    if (!user) return res.status(404).json({ code: 'NOT_FOUND', error: 'No user with that GitHub id.' });

    console.info(`[admin] ${req.user!.login} set plan of ${user.login} to ${plan}${expiresAt ? ` until ${expiresAt}` : ''}`);
    res.json({ githubId: user.githubId, login: user.login, plan: effectivePlan(user, cfg.adminIds), storedPlan: user.plan, planExpiresAt: user.planExpiresAt ?? null });
  });

  return router;
}
