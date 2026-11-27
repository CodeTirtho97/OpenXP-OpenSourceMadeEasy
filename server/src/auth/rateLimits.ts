import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import type { Request, Response } from 'express';
import type { AppConfig } from '../appConfig.js';
import { effectivePlan, limitsFor } from '../plans/plans.js';

const tooMany = (_req: Request, res: Response) =>
  res.status(429).json({ code: 'RATE_LIMITED', error: 'Too many requests. Please slow down a little.' });

/** Per-user (or per-IP when signed out) limit from the plan's apiRequestsPerMinute. */
export function apiRateLimit(cfg: AppConfig) {
  return rateLimit({
    windowMs: 60_000,
    limit: (req: Request) => limitsFor(req.user ? effectivePlan(req.user, cfg.adminIds) : 'free').apiRequestsPerMinute,
    keyGenerator: (req: Request) => (req.user ? `u:${req.user.id}` : `ip:${ipKeyGenerator(req.ip ?? '')}`),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: tooMany,
  });
}

/** Sign-in endpoints get a tighter, IP-based limit. */
export function authRateLimit(limit = 20) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    keyGenerator: (req: Request) => `ip:${ipKeyGenerator(req.ip ?? '')}`,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: tooMany,
  });
}
