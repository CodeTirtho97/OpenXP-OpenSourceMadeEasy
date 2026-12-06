import { Router, type Request } from 'express';
import type { Store } from 'express-session';
import { z } from 'zod';
import type { AppConfig } from '../appConfig.js';
import { revokeGitHubToken } from '../auth/oauth.js';
import { countOtherSessions, destroyOtherSessions, destroyUserSessions, SESSION_COOKIE } from '../auth/session.js';
import { decryptToken } from '../auth/tokenCrypto.js';
import { PullRequest } from '../models/PullRequest.js';
import { WatchedPr } from '../models/WatchedPr.js';
import { Claim } from '../models/Claim.js';
import { UsageCounter } from '../models/UsageCounter.js';
import { User } from '../models/User.js';
import { progress } from '../scoring/levels.js';
import { TECH, WORK } from '../suggest/interests.js';

const patchSchema = z
  .object({
    preferredLangs: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    weeklyGoal: z.number().int().min(0).max(100).optional(),
    preferredTech: z.array(z.enum(TECH)).max(TECH.length).optional(),
    preferredWork: z.array(z.enum(WORK)).max(WORK.length).optional(),
    /** Hide (true) or bring back (false) the first-run welcome checklist. */
    onboardingDismissed: z.boolean().optional(),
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
    preferredTech: u.preferredTech ?? [],
    preferredWork: u.preferredWork ?? [],
    weeklyGoal: u.weeklyGoal,
    totalPoints: u.totalPoints,
    level: u.level,
    progress: progress(u.totalPoints),
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt ?? null,
    lastPrSyncAt: u.lastPrSyncAt ?? null,
  };
}

/** First-run welcome checklist: pick languages → run a first search → claim a starter issue. */
async function onboarding(req: Request) {
  const u = req.user!;
  const claimed = Boolean(await Claim.exists({ userId: u._id }));
  const steps = { languages: u.preferredLangs.length > 0, searched: Boolean(u.firstSearchAt), claimed };
  return { ...steps, done: Object.values(steps).every(Boolean), dismissed: Boolean(u.onboardingDismissedAt) };
}

/** The signed-in player's own account: profile, settings, sessions, data export and account deletion. */
export function meRouter(cfg: AppConfig, store: Store): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json({ ...publicUser(req), onboarding: await onboarding(req) });
  });

  router.patch('/', async (req, res) => {
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: 'Invalid settings', issues: parsed.error.issues });
    const { onboardingDismissed, ...fields } = parsed.data;
    Object.assign(req.user!, fields);
    if (onboardingDismissed === true) req.user!.onboardingDismissedAt = new Date();
    if (onboardingDismissed === false) req.user!.onboardingDismissedAt = undefined;
    await req.user!.save();
    res.json({ ...publicUser(req), onboarding: await onboarding(req) });
  });

  /** Other places the user is signed in (for "Sign out on all other devices"). */
  router.get('/sessions', async (req, res) => {
    res.json({ others: await countOtherSessions(store, req.user!.id as string, req.sessionID) });
  });

  /** Signs the user out on every other device and browser; this one stays signed in. */
  router.delete('/sessions/others', async (req, res) => {
    res.json({ ended: await destroyOtherSessions(store, req.user!.id as string, req.sessionID) });
  });

  /** Everything stored about the user, as one JSON file (never tokens). */
  router.get('/export', async (req, res) => {
    const u = req.user!;
    const [claims, prs, watchedPrs, usage] = await Promise.all([
      Claim.find({ userId: u._id }).select('-_id -__v -userId').lean(),
      PullRequest.find({ userId: u._id }).select('-_id -__v -userId').lean(),
      WatchedPr.find({ userId: u._id }).select('-_id -__v -userId -repoLower').lean(),
      UsageCounter.find({ userId: u._id }).select('-_id -__v -userId -expireAt').lean(),
    ]);
    const data = {
      exportedAt: new Date().toISOString(),
      about: 'Everything OpenXP stores about you. Your GitHub token is never included.',
      profile: publicUser(req),
      settings: { preferredLangs: u.preferredLangs, preferredTech: u.preferredTech, preferredWork: u.preferredWork, weeklyGoal: u.weeklyGoal, savedFilters: u.presets, tutorialHidden: Boolean(u.onboardingDismissedAt) },
      claims,
      pullRequests: prs,
      watchedPullRequests: watchedPrs,
      dailyUsage: usage,
    };
    res.setHeader('Content-Disposition', `attachment; filename="openxp-${u.login}-${data.exportedAt.slice(0, 10)}.json"`);
    res.type('application/json').send(JSON.stringify(data, null, 2));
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
    // Every per-user collection
    await Promise.all([
      PullRequest.deleteMany({ userId: user._id }),
      WatchedPr.deleteMany({ userId: user._id }),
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
