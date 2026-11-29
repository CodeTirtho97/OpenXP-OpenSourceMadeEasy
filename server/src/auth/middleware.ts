import type { RequestHandler } from 'express';
import type { AppConfig } from '../appConfig.js';
import { dbStatus } from '../db.js';
import { User } from '../models/User.js';
import { effectivePlan } from '../plans/plans.js';

/** Attaches the signed-in user (if any) so later middleware (e.g. rate limits) can use the plan. */
export const loadUser: RequestHandler = async (req, _res, next) => {
  const id = req.session?.userId;
  if (id && dbStatus() === 'up') {
    const user = await User.findById(id);
    if (user) req.user = user;
  }
  next();
};

/** 401 unless signed in; a revoked GitHub token ends the session. Sets req.plan. */
export function requireAuth(cfg: AppConfig): RequestHandler {
  return (req, res, next) => {
    const user = req.user;
    if (!user) return res.status(401).json({ code: 'UNAUTHENTICATED', error: 'Please sign in.' });
    if (user.tokenInvalid) {
      return req.session.destroy(() =>
        res.status(401).json({ code: 'TOKEN_REVOKED', error: 'Your GitHub access was revoked or expired. Please sign in again.' }),
      );
    }
    req.plan = effectivePlan(user, cfg.adminIds);
    next();
  };
}

/** 403 unless the signed-in player is an Admin (run after requireAuth, which sets req.plan). */
export const requireAdmin: RequestHandler = (req, res, next) => {
  if (req.plan !== 'admin') return res.status(403).json({ code: 'FORBIDDEN', error: 'Admins only.' });
  next();
};

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

/** CSRF guard: state-changing requests must come from our own origin (cookies are SameSite=Lax too). */
export function sameOriginOnly(appOrigin: string): RequestHandler {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.get('origin') ?? originOf(req.get('referer'));
    if (origin === appOrigin) return next();
    res.status(403).json({ code: 'CSRF', error: 'Cross-site request blocked.' });
  };
}
