import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../appConfig.js';
import { UsageCounter } from '../models/UsageCounter.js';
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

export function adminRouter(cfg: AppConfig): Router {
  const router = Router();

  router.get('/users', async (_req, res) => {
    const users = await User.find().sort({ createdAt: -1 }).limit(500).lean();
    const usage = await UsageCounter.find({ day: utcDay(), userId: { $in: users.map((u) => u._id) } }).lean();
    const usageById = new Map(usage.map((u) => [String(u.userId), u.counters]));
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
        usageToday: {
          freshFetches: usageById.get(String(u._id))?.freshFetches ?? 0,
          prSyncs: usageById.get(String(u._id))?.prSyncs ?? 0,
          gsocRefreshes: usageById.get(String(u._id))?.gsocRefreshes ?? 0,
        },
      })),
    });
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
