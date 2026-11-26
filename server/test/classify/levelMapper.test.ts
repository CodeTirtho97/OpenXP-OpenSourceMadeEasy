import { describe, it, expect } from 'vitest';
import { mapLevel } from '../../src/classify/levelMapper.js';

// classifier.json slotRange is 35..65, so C=50 is the middle of the scale and C<=35 / C>=65 are the ends.
const real = { isPractice: false };
const practice = { isPractice: true };

describe('mapLevel: required cases (plan §9.3)', () => {
  it.each([
    ['C=0, docs label', 0, ['docs'], real, 1, 'EASY', 'AUTO', 10],
    ['C=0, bug label (the very easiest slot may be L1 for any issue)', 0, ['bug'], real, 1, 'EASY', 'AUTO', 10],
    ['slot 1, bug label (Rule 1: other L1 slots become L2 EASY)', 37.1, ['bug'], real, 2, 'EASY', 'AUTO', 20],
    ['slot 2, bug label (Rule 1)', 40, ['bug'], real, 2, 'EASY', 'AUTO', 20],
    ['C=50 → slot 10', 50, ['bug'], real, 4, 'MEDIUM', 'AUTO', 150],
    ['C=100 → slot 20', 100, ['bug'], real, 7, 'HARD', 'AUTO', 1000],
    ['C at the top of slotRange → last slot', 65, ['bug'], real, 7, 'HARD', 'AUTO', 1000],
    ['C at the bottom of slotRange, docs → first slot', 35, ['docs'], real, 1, 'EASY', 'AUTO', 10],
    ['docs with high C (Rule 2: capped at L2 HARD)', 60, ['docs'], real, 2, 'HARD', 'AUTO', 70],
    ['maintainer override sets the tier', 50, ['bug', 'difficulty-hard'], real, 4, 'HARD', 'MAINTAINER', 220],
    ['practice repo, high C', 90, ['enhancement'], practice, 1, 'EASY', 'AUTO', 10],
    ['practice repo, any C', 0, [], practice, 1, 'EASY', 'AUTO', 10],
  ])('%s', (_name, C, labels, repo, level, tier, source, basePoints) => {
    const r = mapLevel(C, labels, repo);
    expect({ level: r.level, tier: r.tier, source: r.source, basePoints: r.basePoints }).toEqual({
      level,
      tier,
      source,
      basePoints,
    });
  });
});

describe('mapLevel: edge cases', () => {
  it('flags docs-only issues (docs/typo labels only) and not mixed or empty label sets', () => {
    expect(mapLevel(0, ['docs'], real).isDocsOnly).toBe(true);
    expect(mapLevel(0, ['typo', 'docs'], real).isDocsOnly).toBe(true);
    expect(mapLevel(0, ['docs', 'bug'], real).isDocsOnly).toBe(false);
    expect(mapLevel(0, [], real).isDocsOnly).toBe(false);
  });

  it('typo-only issues are docs-only and capped at L2 HARD', () => {
    const r = mapLevel(80, ['typo'], real);
    expect([r.level, r.tier, r.isDocsOnly]).toEqual([2, 'HARD', true]);
  });

  it('a maintainer override changes only the tier, never the level', () => {
    const r = mapLevel(42, ['bug', 'size-xl'], real); // slot 4 → L2 MEDIUM, override → HARD
    expect([r.level, r.tier, r.source]).toEqual([2, 'HARD', 'MAINTAINER']);
    const easy = mapLevel(50, ['bug', 'size-xs'], real);
    expect([easy.level, easy.tier]).toEqual([4, 'EASY']);
  });

  it('uses the first override label when several are present', () => {
    expect(mapLevel(50, ['difficulty-hard', 'size-xs'], real).tier).toBe('HARD');
    expect(mapLevel(50, ['size-xs', 'difficulty-hard'], real).tier).toBe('EASY');
  });

  it('a practice repo ignores maintainer overrides too (always L1 EASY)', () => {
    const r = mapLevel(70, ['difficulty-hard'], practice);
    expect([r.level, r.tier]).toEqual([1, 'EASY']);
  });

  it('clamps out-of-range and non-finite complexity', () => {
    expect(mapLevel(-20, ['docs'], real).level).toBe(1);
    expect(mapLevel(250, ['bug'], real).level).toBe(7);
    expect(mapLevel(Number.NaN, ['bug'], real).level).toBe(1); // unknown complexity is treated as 0
  });

  it('level/tier never goes down as complexity goes up (non-docs issues)', () => {
    let previous = -1;
    for (let c = 0; c <= 100; c += 0.5) {
      const r = mapLevel(c, ['bug'], real);
      const rank = r.level * 3 + ['EASY', 'MEDIUM', 'HARD'].indexOf(r.tier);
      expect(rank).toBeGreaterThanOrEqual(previous);
      previous = rank;
    }
  });

  it('basePoints come from levels.json for the final level and tier', () => {
    expect(mapLevel(46, ['bug'], real)).toMatchObject({ level: 3, tier: 'MEDIUM', basePoints: 80 });
  });
});
