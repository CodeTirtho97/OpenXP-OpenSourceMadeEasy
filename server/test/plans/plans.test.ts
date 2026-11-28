import { describe, it, expect } from 'vitest';
import { effectivePlan, isWithinLimit, limitsFor } from '../../src/plans/plans.js';

const NOW = new Date('2026-11-27T12:00:00Z');
const ADMINS = [180113600];

describe('effectivePlan', () => {
  it.each([
    ['admin id (stored plan ignored)', { githubId: 180113600, plan: 'free' }, 'admin'],
    ['pro without expiry', { githubId: 1, plan: 'pro' }, 'pro'],
    ['pro expiring in the future', { githubId: 1, plan: 'pro', planExpiresAt: new Date('2026-12-31') }, 'pro'],
    ['pro already expired', { githubId: 1, plan: 'pro', planExpiresAt: new Date('2026-11-01') }, 'free'],
    ['free', { githubId: 1, plan: 'free' }, 'free'],
    ['unknown stored value', { githubId: 1, plan: 'platinum' }, 'free'],
    ['missing plan', { githubId: 1 }, 'free'],
    ['"admin" stored in the DB is not trusted', { githubId: 1, plan: 'admin' }, 'free'],
  ])('%s', (_name, user, expected) => {
    expect(effectivePlan(user, ADMINS, NOW)).toBe(expected);
  });
});

describe('limitsFor', () => {
  it('gives free users the published limits', () => {
    expect(limitsFor('free')).toMatchObject({ freshFetchesPerDay: 10, maxLanguagesPerSearch: 2, maxActiveClaims: 5, resumeFormats: ['md', 'tex'] });
  });
  it('gives pro more and admin unlimited (null)', () => {
    expect(limitsFor('pro').freshFetchesPerDay).toBe(100);
    expect(limitsFor('admin').freshFetchesPerDay).toBeNull();
    expect(limitsFor('admin').resumeFormats).toContain('tex');
  });
});

describe('isWithinLimit', () => {
  it('treats null as unlimited', () => {
    expect(isWithinLimit(null, 1_000_000)).toBe(true);
    expect(isWithinLimit(5, 4)).toBe(true);
    expect(isWithinLimit(5, 5)).toBe(false);
  });
});
