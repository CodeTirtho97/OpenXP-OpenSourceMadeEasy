import { Router, type Request } from 'express';
import type { Store } from 'express-session';
import { z } from 'zod';
import type { AppConfig } from '../appConfig.js';
import { revokeGitHubToken } from '../auth/oauth.js';
import { destroyUserSessions, SESSION_COOKIE } from '../auth/session.js';
import { decryptToken } from '../auth/tokenCrypto.js';
import { PullRequest } from '../models/PullRequest.js';
import { Claim } from '../models/Claim.js';
import { UsageCounter } from '../models/UsageCounter.js';
import { User } from '../models/User.js';
import { progress } from '../scoring/levels.js';

const patchSchema = z
  .object({
    preferredLangs: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    weeklyGoal: z.number().int().min(0).max(100).optional(),
  })
  .strict();

/** The only user fields the client ever sees (never tokens). */
export function publicUser(req: Request) {
  const u = req.user!;
  return {
    id: u.id as string,
    githubId: u.githubId,
    login: u.login,
    avatarUrl: u.avatarUrl,
    plan: req.plan!,
    isAdmin: req.plan === 'admin',
    planExpiresAt: u.planExpiresAt ?? null,
    preferredLangs: u.preferredLangs,
    weeklyGoal: u.weeklyGoal,
    totalPoints: u.totalPoints,
    level: u.level,
    progress: progress(u.totalPoints),
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt ?? null,
  };
}

export function meRouter(cfg: AppConfig, store: Store): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(publicUser(req));
  });

  router.patch('/', async (req, res) => {
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: 'Invalid settings', issues: parsed.error.issues });
    Object.assign(req.user!, parsed.data);
    await req.user!.save();
    res.json(publicUser(req));
  });

  /** Deletes the account and everything linked to it. The body must repeat the user's login. */
  router.delete('/', async (req, res) => {
    const user = req.user!;
    const confirm = (req.body as { confirm?: unknown })?.confirm;
    if (confirm !== user.login)
      return res.status(400).json({ code: 'CONFIRMATION_MISMATCH', error: `Type your GitHub username (${user.login}) to confirm.` });

    const withToken = await User.findById(user._id).select('+tokenEnc');
    if (withToken?.tokenEnc) {
      try {
        await revokeGitHubToken(cfg, decryptToken(withToken.tokenEnc, cfg.tokenKey));
      } catch {
        /* best effort: the user can also revoke it in GitHub settings */
      }
    }
    // Every per-user collection (plan §7A A.14)
    await Promise.all([
      PullRequest.deleteMany({ userId: user._id }),
      UsageCounter.deleteMany({ userId: user._id }),
      Claim.deleteMany({ userId: user._id }),
    ]);
    await User.deleteOne({ _id: user._id });
    await destroyUserSessions(store, user.id as string);
    res.clearCookie(SESSION_COOKIE);
    res.json({ ok: true });
  });

  return router;
}

export { User };
