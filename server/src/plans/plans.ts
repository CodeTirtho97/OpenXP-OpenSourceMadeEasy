import { plansConfig, type PlanLimits, type PlanName } from '../config/index.js';

export interface PlanUser {
  githubId: number;
  plan?: string | null;
  planExpiresAt?: Date | null;
}

/** admin (by GitHub id, never stored) → pro (if not expired) → free. */
export function effectivePlan(user: PlanUser, adminIds: number[], now: Date = new Date()): PlanName {
  if (adminIds.includes(user.githubId)) return 'admin';
  if (user.plan === 'pro' && (!user.planExpiresAt || user.planExpiresAt.getTime() > now.getTime())) return 'pro';
  return 'free';
}

/** A plan's limits (searches, saved filters, API requests per minute…) from plans.json. */
export function limitsFor(plan: PlanName): PlanLimits {
  return plansConfig.plans[plan];
}

/** null = unlimited. */
export function isWithinLimit(limit: number | null, used: number): boolean {
  return limit === null || used < limit;
}
