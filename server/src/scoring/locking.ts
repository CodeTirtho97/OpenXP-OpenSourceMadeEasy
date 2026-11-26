import { levelsConfig, type LevelsConfig, type Tier } from '../config/index.js';
import type { LockedPoints } from './points.js';

interface Classified {
  level: number;
  tier: Tier;
  basePoints: number;
}

/** Snapshot taken when a user claims an issue. Later reclassification of the issue never changes it. */
export function lockForClaim(issue: Classified, userLevel: number): LockedPoints {
  return { level: issue.level, tier: issue.tier, basePoints: issue.basePoints, userLevel };
}

export interface ResolveInput {
  claim?: { locked: LockedPoints } | null;
  /** The issue the PR closes, if it is in our database. */
  issue?: Classified | null;
  userLevel: number;
  /** The tier the user picked for an unclassified PR (it is then locked). */
  chosenTier?: Tier;
}

/**
 * Which locked values score a merged PR (plan §10.4): the claim's, else the closed issue's, else a
 * fallback of the user's own level at EASY marked `unclassified`.
 */
export function resolveLocked(
  input: ResolveInput,
  levels: LevelsConfig = levelsConfig,
): { locked: LockedPoints; unclassified: boolean } {
  if (input.claim) return { locked: input.claim.locked, unclassified: false };
  if (input.issue) return { locked: lockForClaim(input.issue, input.userLevel), unclassified: false };
  const tier = input.chosenTier ?? 'EASY';
  const level = levels.levels.find((l) => l.level === input.userLevel) ?? levels.levels[0];
  return {
    locked: { level: level.level, tier, basePoints: level.points[tier], userLevel: input.userLevel },
    unclassified: true,
  };
}
