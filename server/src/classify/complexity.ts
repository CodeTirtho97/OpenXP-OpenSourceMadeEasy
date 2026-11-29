import { classifierConfig, type ClassifierConfig } from '../config/index.js';

export interface ComplexityIssue {
  /** Canonical labels (see normalizeLabels). */
  labels: string[];
  body: string;
  commentsCount: number;
}

export interface ComplexityRepo {
  stars: number;
  contributorsCount?: number | null;
}

// JS ("at fn (file.js:1:5)"), Java ("at a.b.C.m(C.java:42)") and Python tracebacks.
// (The plan's first draft required "(" right after the name, which missed JS traces.)
const STACK_TRACE = /\bat\s+[^\n(]+\([^)\n]*:\d+(?::\d+)?\)|Traceback \(most recent/;
const FILE_PATH = /[\w\-/]+\.(?:js|ts|tsx|jsx|py|java|go|rs|kt|rb|php|cs|cpp|c|h)\b/g;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

function labelScore(labels: string[], cfg: ClassifierConfig): number {
  const values = labels.map((l) => cfg.labelValues[l]).filter((v): v is number => v !== undefined);
  return values.length > 0 ? Math.max(...values) : cfg.noLabelDefault;
}

function lengthPart(body: string, cfg: ClassifierConfig): number {
  const bucket = cfg.text.lengthBuckets.find((b) => body.length < b.maxCharsExclusive);
  return bucket ? bucket.points : cfg.text.lengthMaxPoints;
}

function textScore(body: string, cfg: ClassifierConfig): number {
  const t = cfg.text;
  const lower = body.toLowerCase();
  const filePaths = (body.match(FILE_PATH) ?? []).length;
  const keywordHits = cfg.hardKeywords.filter((k) => lower.includes(k)).length; // distinct keywords
  return Math.min(
    100,
    lengthPart(body, cfg) +
      (STACK_TRACE.test(body) ? t.stackTraceBonus : 0) +
      Math.min(t.filePathCap, t.filePathPoints * filePaths) +
      Math.min(t.hardKeywordCap, t.hardKeywordPoints * keywordHits),
  );
}

function discussionScore(issue: ComplexityIssue, cfg: ClassifierConfig): number {
  const d = cfg.discussion;
  return Math.min(100, issue.commentsCount * d.pointsPerComment + (issue.labels.includes('needs-design') ? d.needsDesignBonus : 0));
}

function repoSizeScore(repo: ComplexityRepo, cfg: ClassifierConfig): number {
  const r = cfg.repoSize;
  return Math.min(
    100,
    Math.log10(Math.max(0, repo.stars) + 1) * r.starsFactor + Math.log10(Math.max(0, repo.contributorsCount ?? 0) + 1) * r.contributorsFactor,
  );
}

/** The four signals (each 0–100, before weighting) that make up the complexity score. */
export interface ComplexityParts {
  labels: number;
  text: number;
  discussion: number;
  repoSize: number;
}

/** Scores each complexity signal (labels, issue text, discussion, repo size) separately, before weighting. */
export function complexityParts(issue: ComplexityIssue, repo: ComplexityRepo, cfg: ClassifierConfig = classifierConfig): ComplexityParts {
  return {
    labels: labelScore(issue.labels, cfg),
    text: textScore(issue.body ?? '', cfg),
    discussion: discussionScore(issue, cfg),
    repoSize: repoSizeScore(repo, cfg),
  };
}

/** Estimated difficulty of an issue, 0 (trivial) to 100 (very hard). Pure; weights come from classifier.json. */
export function complexity(issue: ComplexityIssue, repo: ComplexityRepo, cfg: ClassifierConfig = classifierConfig): number {
  const w = cfg.weights;
  const p = complexityParts(issue, repo, cfg);
  const c = w.labels * p.labels + w.text * p.text + w.discussion * p.discussion + w.repoSize * p.repoSize;
  return clamp(c, 0, 100);
}
