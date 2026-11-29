import { classifierConfig, levelsConfig, type ClassifierConfig, type LevelsConfig, type Tier } from '../config/index.js';

export interface LevelResult {
  level: number;
  tier: Tier;
  source: 'AUTO' | 'MAINTAINER';
  isDocsOnly: boolean;
  basePoints: number;
}

const TIERS: Tier[] = ['EASY', 'MEDIUM', 'HARD'];

/**
 * Maps a complexity score to one of 21 slots (7 levels × 3 tiers), then applies the rules. Real issues
 * cluster in a narrow complexity band, so C is first stretched from `slotRange` (classifier.json) to 0–100.
 *  1. Level 1 is for docs issues, practice repos, and the very easiest slot(s) of other issues
 *     (`level1NonDocsMaxSlot`); other L1 slots are bumped to L2 EASY.
 *  2. Docs-only issues never go above L2 (they become L2 HARD).
 *  3. A maintainer difficulty label overrides the tier (never the level).
 *  4. Practice repos are always L1 EASY.
 */
/** Stretches C from `slotRange` to 0–100 and picks the slot (0 = L1 EASY … 20 = L7 HARD). */
export function slotFor(C: number, cfg: ClassifierConfig = classifierConfig, levels: LevelsConfig = levelsConfig): { score: number; slot: number } {
  const slotCount = levels.levels.length * 3;
  const { minC, maxC } = cfg.slotRange;
  const score = Number.isFinite(C) ? Math.min(100, Math.max(0, ((C - minC) / (maxC - minC)) * 100)) : 0;
  return { score, slot: Math.min(slotCount - 1, Math.floor((score / 100) * slotCount)) };
}

/** Turns a complexity score into the issue's level and tier, with caps for docs-only and practice-repo issues. */
export function mapLevel(
  C: number,
  labels: string[],
  repo: { isPractice: boolean },
  cfg: ClassifierConfig = classifierConfig,
  levels: LevelsConfig = levelsConfig,
): LevelResult {
  const { slot } = slotFor(C, cfg, levels);
  let level = Math.floor(slot / 3) + 1;
  let tier: Tier = TIERS[slot % 3];
  let source: LevelResult['source'] = 'AUTO';
  const isDocsOnly = labels.length > 0 && labels.every((l) => l === 'docs' || l === 'typo');

  if (level === 1 && !(isDocsOnly || repo.isPractice) && slot > cfg.level1NonDocsMaxSlot) {
    level = 2;
    tier = 'EASY';
  }
  if (isDocsOnly && level > 2) {
    level = 2;
    tier = 'HARD';
  }
  const override = labels.find((l) => l in cfg.maintainerOverrides);
  if (override) {
    tier = cfg.maintainerOverrides[override];
    source = 'MAINTAINER';
  }
  if (repo.isPractice) {
    level = 1;
    tier = 'EASY';
    source = 'AUTO';
  }

  const basePoints = levels.levels.find((l) => l.level === level)!.points[tier];
  return { level, tier, source, isDocsOnly, basePoints };
}
