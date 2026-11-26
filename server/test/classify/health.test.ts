import { describe, it, expect } from 'vitest';
import { health, isLowHealth } from '../../src/classify/health.js';

const NOW = new Date('2026-11-26T12:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 3600 * 1000);
const HOURS_14_DAYS = 14 * 24;

const base = {
  pushedAt: daysAgo(1),
  medianReplyHours: 0 as number | null | undefined,
  mergeRate: 1 as number | null | undefined,
  hasContributing: true,
  hasCoc: true,
  hasCi: true,
  license: 'MIT' as string | null | undefined,
};

describe('health', () => {
  it('is 100 for a perfect repo', () => {
    expect(health(base, NOW)).toBe(100);
  });

  it('is 0 for a dead, silent, unmerged, undocumented repo', () => {
    expect(
      health(
        { ...base, pushedAt: daysAgo(200), medianReplyHours: HOURS_14_DAYS * 2, mergeRate: 0, hasContributing: false, hasCoc: false, hasCi: false, license: null },
        NOW,
      ),
    ).toBe(0);
  });

  it('uses neutral defaults for unknown reply time and merge rate', () => {
    // recency 0, reply .3*.25, merge .3*.25, community 0 → 15
    expect(
      health({ ...base, pushedAt: daysAgo(200), medianReplyHours: null, mergeRate: undefined, hasContributing: false, hasCoc: false, hasCi: false, license: undefined }, NOW),
    ).toBe(15);
  });

  it('combines the four parts with the 30/25/25/20 weights', () => {
    // recency .5 (60d) → .15 ; reply 7 days → .5 → .125 ; merge .5 → .125 ; community 2/4 → .1  = 0.5
    expect(
      health({ ...base, pushedAt: daysAgo(60), medianReplyHours: 7 * 24, mergeRate: 0.5, hasCoc: false, hasCi: false }, NOW),
    ).toBe(50);
  });

  it.each([
    [29, 1],
    [30, 1],
    [31, 0.5],
    [90, 0.5],
    [91, 0],
  ])('a push %i days ago gives recency %f', (days, recency) => {
    const zeroed = { ...base, medianReplyHours: HOURS_14_DAYS, mergeRate: 0, hasContributing: false, hasCoc: false, hasCi: false, license: null };
    expect(health({ ...zeroed, pushedAt: daysAgo(days) }, NOW)).toBe(Math.round(100 * 0.3 * recency));
  });

  it('clamps reply score at 0 for very slow maintainers and at 1 for instant ones', () => {
    const slow = health({ ...base, medianReplyHours: 10_000 }, NOW);
    const fast = health({ ...base, medianReplyHours: -5 }, NOW);
    expect(slow).toBe(75);
    expect(fast).toBe(100);
  });

  it('flags low health (< 30) so the feed can hide it by default', () => {
    expect(isLowHealth(29)).toBe(true);
    expect(isLowHealth(30)).toBe(false);
  });
});
