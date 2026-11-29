import { levelsConfig, type LevelsConfig } from '../config/index.js';

/** Highest level whose `minPoints` the user has reached. */
export function levelFor(points: number, cfg: LevelsConfig = levelsConfig): number {
  let level = cfg.levels[0].level;
  for (const l of cfg.levels) if (points >= l.minPoints) level = l.level;
  return level;
}

/** The XP needed to reach a level (throws for an unknown level). */
export function minPointsFor(level: number, cfg: LevelsConfig = levelsConfig): number {
  const found = cfg.levels.find((l) => l.level === level);
  if (!found) throw new Error(`Unknown level ${level}`);
  return found.minPoints;
}

export interface Progress {
  level: number;
  name: string;
  nextLevel: number | null;
  nextName: string | null;
  pointsNeeded: number;
  /** Progress through the current level toward the next one, 0–100. */
  percent: number;
}

/** Where a player stands: level, name, XP to the next level and percent of the way there. */
export function progress(points: number, cfg: LevelsConfig = levelsConfig): Progress {
  const safe = Math.max(0, points);
  const level = levelFor(safe, cfg);
  const current = cfg.levels.find((l) => l.level === level)!;
  const next = cfg.levels.find((l) => l.level === level + 1);
  if (!next) return { level, name: current.name, nextLevel: null, nextName: null, pointsNeeded: 0, percent: 100 };
  const span = next.minPoints - current.minPoints;
  return {
    level,
    name: current.name,
    nextLevel: next.level,
    nextName: next.name,
    pointsNeeded: next.minPoints - safe,
    percent: Math.min(100, Math.max(0, Math.round(((safe - current.minPoints) / span) * 100))),
  };
}
