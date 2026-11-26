import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { classifyIssue } from '../../src/classify/index.js';
import { levelsConfig } from '../../src/config/index.js';

// Real issues saved by `npm run calibrate` (plan §9.5). These tests guard the *shape* of the
// classification, so later tuning of classifier.json can't silently break the easy or hard ends.
interface Sample {
  repo: { fullName: string; stars: number; contributorsCount: number | null };
  number: number;
  title: string;
  labels: string[];
  body: string;
  commentsCount: number;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const samples: Sample[] = JSON.parse(fs.readFileSync(path.resolve(here, '../fixtures/calibration/issues.json'), 'utf8'));
const classify = (s: Sample) =>
  classifyIssue(
    { rawLabels: s.labels, body: s.body, commentsCount: s.commentsCount },
    { stars: s.repo.stars, contributorsCount: s.repo.contributorsCount, isPractice: false },
  );
const results = samples.map((s) => ({ s, c: classify(s) }));
const find = (fullName: string, n: number) => {
  const r = results.find((x) => x.s.repo.fullName === fullName && x.s.number === n);
  if (!r) throw new Error(`fixture ${fullName}#${n} missing`);
  return r.c;
};

describe('calibration fixtures', () => {
  it('has a meaningful sample', () => {
    expect(samples.length).toBeGreaterThan(100);
    expect(new Set(samples.map((s) => s.repo.fullName)).size).toBeGreaterThan(20);
  });

  it('uses every level from L2 up, with no level swallowing the feed', () => {
    const share = (level: number) => results.filter((r) => r.c.level === level).length / results.length;
    for (let level = 2; level <= levelsConfig.levels.length; level++) expect(share(level), `L${level}`).toBeGreaterThanOrEqual(0.03);
    for (let level = 1; level <= levelsConfig.levels.length; level++) expect(share(level), `L${level}`).toBeLessThanOrEqual(0.4);
  });

  it('Level 1 is about 3–6% of issues; non-docs issues there are always EASY, and docs never exceed Level 2', () => {
    const l1 = results.filter((r) => r.c.level === 1).length / results.length;
    expect(l1).toBeGreaterThanOrEqual(0.03);
    expect(l1).toBeLessThanOrEqual(0.06);
    for (const { c, s } of results) {
      if (c.level === 1) expect(c.isDocsOnly || c.tier === 'EASY', s.title).toBe(true);
      if (c.isDocsOnly) expect(c.level, s.title).toBeLessThanOrEqual(2);
    }
  });

  it('is internally consistent (points match levels.json, complexity within 0..100)', () => {
    for (const { c } of results) {
      expect(c.complexity).toBeGreaterThanOrEqual(0);
      expect(c.complexity).toBeLessThanOrEqual(100);
      expect(c.basePoints).toBe(levelsConfig.levels[c.level - 1].points[c.tier]);
    }
  });

  describe('pinned real issues (ranges, not exact values, so small tuning is allowed)', () => {
    it('a documentation-only translation tracker is an entry-level docs task', () => {
      const c = find('WordPress/wordpress-playground', 4662);
      expect(c.isDocsOnly).toBe(true);
      expect(c.level).toBeLessThanOrEqual(2);
    });
    it('a small bug report in a ~300★ app is low-level', () => {
      expect(find('DIGI-UW/OpenELIS-Global-2', 4837).level).toBeLessThanOrEqual(3);
    });
    it('a performance issue in a 140k★ framework is high-level', () => {
      expect(find('vercel/next.js', 101932).level).toBeGreaterThanOrEqual(6);
    });
  });
});
