import { describe, it, expect } from 'vitest';
import { classifyIssue } from '../../src/classify/index.js';
import { classifierConfig, labelDictionary, levelsConfig, scoringConfig } from '../../src/config/index.js';

const repo = { stars: 500, contributorsCount: 20, isPractice: false };

describe('classifyIssue (pipeline)', () => {
  it('normalises labels, scores and maps in one call', () => {
    const r = classifyIssue(
      { rawLabels: ['Good First Issue', 'Documentation', 'wat'], body: 'Fix the README typo', commentsCount: 1 },
      repo,
    );
    expect(r.labels).toEqual(['good-first-issue', 'docs']);
    expect(r.isDocsOnly).toBe(false); // good-first-issue is not docs/typo
    expect(r.complexity).toBeGreaterThan(0);
    expect(r.complexity).toBeLessThan(100);
    expect(r.basePoints).toBe(levelsConfig.levels[r.level - 1].points[r.tier]);
  });

  it('classifies a docs-only issue as Level 1 or 2', () => {
    const r = classifyIssue({ rawLabels: ['documentation'], body: 'typo in README', commentsCount: 0 }, repo);
    expect(r.isDocsOnly).toBe(true);
    expect(r.level).toBeLessThanOrEqual(2);
  });

  it('respects maintainer difficulty labels', () => {
    const r = classifyIssue({ rawLabels: ['bug', 'Difficulty: Hard'], body: 'x'.repeat(400), commentsCount: 2 }, repo);
    expect(r.tier).toBe('HARD');
    expect(r.difficultySource).toBe('MAINTAINER');
  });

  it('puts practice repos at L1 EASY', () => {
    const r = classifyIssue({ rawLabels: ['enhancement'], body: 'x'.repeat(5000), commentsCount: 30 }, { ...repo, isPractice: true });
    expect([r.level, r.tier]).toEqual([1, 'EASY']);
  });

  it('classifies 1,000 issues in under a second (plan §9 acceptance)', () => {
    const labelsPool = [['bug'], ['docs'], ['enhancement', 'help wanted'], [], ['good first issue'], ['performance']];
    const issues = Array.from({ length: 1000 }, (_, i) => ({
      rawLabels: labelsPool[i % labelsPool.length],
      body: `Issue ${i} ` + 'lorem ipsum src/file.ts '.repeat(i % 80),
      commentsCount: i % 15,
    }));
    const start = performance.now();
    for (const issue of issues) classifyIssue(issue, repo);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('config sanity', () => {
  it('classifier weights sum to 1', () => {
    const w = classifierConfig.weights;
    expect(w.labels + w.text + w.discussion + w.repoSize).toBeCloseTo(1, 10);
  });
  it('health weights sum to 1', () => {
    const w = classifierConfig.health.weights;
    expect(w.recency + w.reply + w.merge + w.community).toBeCloseTo(1, 10);
  });
  it('levels are 1..7 with rising points per tier and per level', () => {
    expect(levelsConfig.levels.map((l) => l.level)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    levelsConfig.levels.forEach((l, i) => {
      expect(l.points.EASY).toBeLessThan(l.points.MEDIUM);
      expect(l.points.MEDIUM).toBeLessThan(l.points.HARD);
      if (i > 0) expect(l.points.EASY).toBeGreaterThan(levelsConfig.levels[i - 1].points.EASY);
    });
  });
  it('every canonical label used by classifier values and overrides exists in the dictionary', () => {
    const canonical = new Set([...Object.values(labelDictionary.exact), ...labelDictionary.patterns.map((p) => p.canonical)]);
    for (const label of [...Object.keys(classifierConfig.labelValues), ...Object.keys(classifierConfig.maintainerOverrides)])
      expect(canonical.has(label), label).toBe(true);
  });
  it('scoring config has the repeat-repo factor', () => {
    expect(scoringConfig.bonusRepeatRepoFactor).toBeGreaterThan(0);
  });
});
