import { complexity, type ComplexityRepo } from './complexity.js';
import { mapLevel, type LevelResult } from './levelMapper.js';
import { normalizeLabels } from './labelNormalizer.js';

export { normalizeLabels } from './labelNormalizer.js';
export { complexity } from './complexity.js';
export { mapLevel } from './levelMapper.js';
export { health, isLowHealth } from './health.js';

export interface RawIssue {
  rawLabels: string[];
  body: string;
  commentsCount: number;
}

export interface Classification {
  labels: string[];
  complexity: number;
  level: number;
  tier: LevelResult['tier'];
  difficultySource: LevelResult['source'];
  isDocsOnly: boolean;
  basePoints: number;
}

/** The full pipeline used by the fetch job (Step D): labels → complexity → level/tier/points. */
export function classifyIssue(issue: RawIssue, repo: ComplexityRepo & { isPractice: boolean }): Classification {
  const labels = normalizeLabels(issue.rawLabels);
  const C = complexity({ labels, body: issue.body, commentsCount: issue.commentsCount }, repo);
  const { level, tier, source, isDocsOnly, basePoints } = mapLevel(C, labels, repo);
  return { labels, complexity: C, level, tier, difficultySource: source, isDocsOnly, basePoints };
}
