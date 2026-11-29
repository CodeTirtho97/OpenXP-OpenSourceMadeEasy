import { scoringConfig, type Tier } from '../config/index.js';

type ScoringConfig = typeof scoringConfig;

/** What the user has already earned (passed in, so calculatePoints stays pure). */
export interface PointsHistory {
  /** Practice-repo PRs that actually scored. */
  practiceScored: number;
  /** Earlier PRs in this repo that were EASY tasks taken at this user level. */
  easyInRepoAtLevel(repoFullName: string, userLevel: number): number;
  isFirstInOrg(owner: string): boolean;
  /** How many merged PRs the user already has in this repo (0 = this is the first). */
  mergedInRepo(repoFullName: string): number;
}

/** Copied at claim time and never changed afterwards (plan §10.2). */
export interface LockedPoints {
  level: number;
  tier: Tier;
  basePoints: number;
  userLevel: number;
}

export interface PointsInput {
  /** selfMerged: GitHub says the PR was merged by its own author (no one else reviewed it). */
  pr: { mergedAt?: Date | null; isDocsOnly: boolean; selfMerged?: boolean };
  locked: LockedPoints;
  repo: { fullName: string; owner: string; stars: number; isPractice: boolean };
  history: PointsHistory;
}

export interface PointsBreakdown {
  base: number;
  multiplier: number;
  belowLevel: boolean;
  belowLevelFactor: number;
  bonuses: { name: string; points: number }[];
  /** Why a PR scored 0 (or was limited), e.g. NOT_MERGED, SELF_MERGED, DOCS_ONLY_ABOVE_LEVEL_2, EASY_PER_REPO_CAP. */
  capsApplied: string[];
}

export interface PointsResult {
  points: number;
  breakdown: PointsBreakdown;
}

/** The XP multiplier for a repo's size, by its star count (bigger repos are worth more). */
export function repoMultiplier(stars: number, cfg: ScoringConfig = scoringConfig): number {
  const tier = cfg.repoMultipliers.find((m) => m.maxStarsExclusive === null || stars < m.maxStarsExclusive);
  return (tier ?? cfg.repoMultipliers[cfg.repoMultipliers.length - 1]).multiplier;
}

/** Points for one merged PR. Only merged PRs ever score. Pure; every number comes from scoring.json. */
export function calculatePoints(input: PointsInput, cfg: ScoringConfig = scoringConfig): PointsResult {
  const { pr, locked, repo, history } = input;
  const multiplier = repoMultiplier(repo.stars, cfg);
  const zero = (cap: string): PointsResult => ({
    points: 0,
    breakdown: { base: locked.basePoints, multiplier, belowLevel: false, belowLevelFactor: 1, bonuses: [], capsApplied: [cap] },
  });

  if (!pr.mergedAt) return zero('NOT_MERGED');
  // A merge is the proof of work only when someone else made it: self-merged PRs are tracked but score 0
  if (pr.selfMerged) return zero('SELF_MERGED');

  if (repo.isPractice) {
    if (history.practiceScored >= cfg.practiceRepoMaxScored) return zero('PRACTICE_REPO_CAP');
    return {
      points: cfg.practiceRepoPoints,
      breakdown: { base: cfg.practiceRepoPoints, multiplier: 1, belowLevel: false, belowLevelFactor: 1, bonuses: [], capsApplied: [] },
    };
  }

  const { level, tier, basePoints, userLevel } = locked;
  if (pr.isDocsOnly && userLevel > cfg.docsOnlyMaxUserLevel) return zero(`DOCS_ONLY_ABOVE_LEVEL_${cfg.docsOnlyMaxUserLevel}`); // still tracked
  if (tier === 'EASY' && history.easyInRepoAtLevel(repo.fullName, userLevel) >= cfg.maxEasyPerRepoPerLevel) return zero('EASY_PER_REPO_CAP');

  const belowLevel = level < userLevel;
  const belowLevelFactor = belowLevel ? cfg.belowLevelFactor : 1;
  let points = basePoints * multiplier * belowLevelFactor;

  const bonuses: PointsBreakdown['bonuses'] = [];
  if (history.isFirstInOrg(repo.owner)) bonuses.push({ name: 'First PR in a new organisation', points: cfg.bonusFirstPrInNewOrg });
  // The 2nd merged PR in a repo earns a bonus that scales with the task; not for docs-only PRs, so tiny
  // typo fixes can't farm it.
  if (history.mergedInRepo(repo.fullName) === 1 && !pr.isDocsOnly)
    bonuses.push({ name: 'Second merged PR in the same repo', points: basePoints * cfg.bonusRepeatRepoFactor });
  for (const b of bonuses) points += b.points;

  return {
    points: Math.round(points),
    breakdown: { base: basePoints, multiplier, belowLevel, belowLevelFactor, bonuses, capsApplied: [] },
  };
}
