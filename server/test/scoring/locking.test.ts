import { describe, it, expect } from 'vitest';
import { lockForClaim, resolveLocked } from '../../src/scoring/locking.js';

describe('lockForClaim', () => {
  it("copies the issue's level, tier and points plus the user's current level", () => {
    expect(lockForClaim({ level: 3, tier: 'MEDIUM', basePoints: 80 }, 2)).toEqual({ level: 3, tier: 'MEDIUM', basePoints: 80, userLevel: 2 });
  });
  it('returns a snapshot, not a live reference', () => {
    const issue = { level: 3, tier: 'MEDIUM' as const, basePoints: 80 };
    const locked = lockForClaim(issue, 2);
    issue.level = 6;
    issue.basePoints = 450;
    expect(locked.level).toBe(3);
    expect(locked.basePoints).toBe(80);
  });
});

describe('resolveLocked (plan §10.4)', () => {
  const claimLocked = { level: 3, tier: 'HARD' as const, basePoints: 120, userLevel: 3 };

  it("uses the claim's locked values when there is a claim, even if the issue changed", () => {
    const r = resolveLocked({ claim: { locked: claimLocked }, issue: { level: 7, tier: 'EASY', basePoints: 500 }, userLevel: 5 });
    expect(r).toEqual({ locked: claimLocked, unclassified: false });
  });

  it("uses the closed issue's classification when there is no claim", () => {
    const r = resolveLocked({ issue: { level: 4, tier: 'MEDIUM', basePoints: 150 }, userLevel: 4 });
    expect(r).toEqual({ locked: { level: 4, tier: 'MEDIUM', basePoints: 150, userLevel: 4 }, unclassified: false });
  });

  it("falls back to the user's level and EASY, marked unclassified, when we know nothing", () => {
    expect(resolveLocked({ userLevel: 3 })).toEqual({
      locked: { level: 3, tier: 'EASY', basePoints: 50, userLevel: 3 },
      unclassified: true,
    });
    expect(resolveLocked({ userLevel: 1 }).locked.basePoints).toBe(10);
  });

  it('lets the user pick the tier once for an unclassified PR', () => {
    const r = resolveLocked({ userLevel: 4, chosenTier: 'HARD' });
    expect(r.locked).toEqual({ level: 4, tier: 'HARD', basePoints: 220, userLevel: 4 });
    expect(r.unclassified).toBe(true);
  });
});
