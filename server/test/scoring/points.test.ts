import { describe, it, expect } from 'vitest';
import { calculatePoints, repoMultiplier, type PointsHistory, type PointsInput } from '../../src/scoring/points.js';

const MERGED = new Date('2026-11-01T00:00:00Z');

interface Scenario {
  merged?: boolean;
  docsOnly?: boolean;
  practice?: boolean;
  userLevel: number;
  issueLevel: number;
  tier: 'EASY' | 'MEDIUM' | 'HARD';
  basePoints: number;
  stars: number;
  firstInOrg?: boolean;
  mergedInRepo?: number;
  easyInRepoAtLevel?: number;
  practiceScored?: number;
  selfMerged?: boolean;
}

function input(s: Scenario): PointsInput {
  const history: PointsHistory = {
    practiceScored: s.practiceScored ?? 0,
    easyInRepoAtLevel: () => s.easyInRepoAtLevel ?? 0,
    isFirstInOrg: () => s.firstInOrg ?? false,
    mergedInRepo: () => s.mergedInRepo ?? 0,
  };
  return {
    pr: { mergedAt: s.merged === false ? null : MERGED, isDocsOnly: s.docsOnly ?? false, selfMerged: s.selfMerged },
    locked: { level: s.issueLevel, tier: s.tier, basePoints: s.basePoints, userLevel: s.userLevel },
    repo: { fullName: 'acme/widgets', owner: 'acme', stars: s.stars, isPractice: s.practice ?? false },
    history,
  };
}
const points = (s: Scenario) => calculatePoints(input(s)).points;

describe('calculatePoints: required scenarios (plan §10.3)', () => {
  it.each<[string, Scenario, number]>([
    ['1  PR not merged', { merged: false, userLevel: 3, issueLevel: 3, tier: 'MEDIUM', basePoints: 80, stars: 8000 }, 0],
    ['2  L1, first practice-repo PR', { practice: true, userLevel: 1, issueLevel: 1, tier: 'EASY', basePoints: 10, stars: 5, practiceScored: 0 }, 10],
    ['3  L1, second practice-repo PR', { practice: true, userLevel: 1, issueLevel: 1, tier: 'EASY', basePoints: 10, stars: 5, practiceScored: 1 }, 0],
    ['4  L3, L3 MEDIUM, 8k stars, first PR in org', { userLevel: 3, issueLevel: 3, tier: 'MEDIUM', basePoints: 80, stars: 8000, firstInOrg: true }, 145],
    ['5  L3 user, L2 HARD, 300 stars, org seen', { userLevel: 3, issueLevel: 2, tier: 'HARD', basePoints: 70, stars: 300 }, 35],
    ['6  L3, docs-only PR', { docsOnly: true, userLevel: 3, issueLevel: 3, tier: 'EASY', basePoints: 50, stars: 1000 }, 0],
    ['7  L1, docs-only, L1 MEDIUM, 2k stars, first in org', { docsOnly: true, userLevel: 1, issueLevel: 1, tier: 'MEDIUM', basePoints: 20, stars: 2000, firstInOrg: true }, 45],
    ['8  4th EASY in the same repo at the same level', { userLevel: 3, issueLevel: 3, tier: 'EASY', basePoints: 50, stars: 1000, easyInRepoAtLevel: 3 }, 0],
    ['9  2nd merged PR in repo, L3 EASY, 1k stars', { userLevel: 3, issueLevel: 3, tier: 'EASY', basePoints: 50, stars: 1000, mergedInRepo: 1 }, 100],
    ['10 3rd merged PR in repo, L3 EASY, 1k stars', { userLevel: 3, issueLevel: 3, tier: 'EASY', basePoints: 50, stars: 1000, mergedInRepo: 2 }, 50],
    ['11 L2, L2 EASY, 50 stars', { userLevel: 2, issueLevel: 2, tier: 'EASY', basePoints: 20, stars: 50 }, 10],
    ['12 2nd PR in repo, L1 MEDIUM (20), 1k stars', { userLevel: 1, issueLevel: 1, tier: 'MEDIUM', basePoints: 20, stars: 1000, mergedInRepo: 1 }, 40],
    ['13 2nd PR in repo, docs-only L2 EASY (20)', { docsOnly: true, userLevel: 2, issueLevel: 2, tier: 'EASY', basePoints: 20, stars: 1000, mergedInRepo: 1 }, 20],
  ])('%s → %i', (_name, scenario, expected) => {
    expect(points(scenario)).toBe(expected);
  });
});

describe('calculatePoints: more rules', () => {
  const base: Scenario = { userLevel: 3, issueLevel: 3, tier: 'MEDIUM', basePoints: 80, stars: 1000 };

  it('3 earlier EASY PRs are fine to score the 3rd, the 4th is capped', () => {
    const easy = { ...base, tier: 'EASY' as const, basePoints: 50 };
    expect(points({ ...easy, easyInRepoAtLevel: 2 })).toBe(50);
    expect(points({ ...easy, easyInRepoAtLevel: 3 })).toBe(0);
  });

  it('the EASY cap only applies to EASY tasks', () => {
    expect(points({ ...base, easyInRepoAtLevel: 10 })).toBe(80);
  });

  it('docs-only PRs still score at user level 2 but not at 3', () => {
    expect(points({ ...base, docsOnly: true, userLevel: 2, issueLevel: 2, basePoints: 40 })).toBe(40);
    expect(points({ ...base, docsOnly: true, userLevel: 3 })).toBe(0);
  });

  it('a practice repo ignores the other rules (no multiplier, bonuses or caps)', () => {
    expect(points({ ...base, practice: true, stars: 100000, firstInOrg: true, mergedInRepo: 1 })).toBe(10);
  });

  it('rounds to a whole number', () => {
    // 20 * 0.5 (below level) * 1.0 = 10 ; 25 * ... use an odd base to force a .5
    expect(points({ userLevel: 4, issueLevel: 3, tier: 'EASY', basePoints: 25, stars: 500 })).toBe(13); // 12.5 → 13
  });

  it('first-in-org and repeat-repo bonuses stack', () => {
    expect(points({ ...base, firstInOrg: true, mergedInRepo: 1 })).toBe(80 + 25 + 80);
  });

  describe('breakdown', () => {
    it('explains every number', () => {
      const r = calculatePoints(input({ userLevel: 3, issueLevel: 2, tier: 'HARD', basePoints: 70, stars: 8000, firstInOrg: true, mergedInRepo: 1 }));
      expect(r.breakdown).toEqual({
        base: 70,
        multiplier: 1.5,
        belowLevel: true,
        belowLevelFactor: 0.5,
        bonuses: [
          { name: 'First PR in a new organisation', points: 25 },
          { name: 'Second merged PR in the same repo', points: 70 },
        ],
        capsApplied: [],
      });
      expect(r.points).toBe(Math.round(70 * 1.5 * 0.5 + 25 + 70));
    });

    it('names the cap that zeroed a PR', () => {
      expect(calculatePoints(input({ merged: false, ...base })).breakdown.capsApplied).toEqual(['NOT_MERGED']);
      expect(calculatePoints(input({ ...base, selfMerged: true, stars: 8000, firstInOrg: true }))).toMatchObject({ points: 0, breakdown: { capsApplied: ['SELF_MERGED'] } });
      expect(calculatePoints(input({ ...base, docsOnly: true })).breakdown.capsApplied).toEqual(['DOCS_ONLY_ABOVE_LEVEL_2']);
      expect(calculatePoints(input({ ...base, tier: 'EASY', easyInRepoAtLevel: 3 })).breakdown.capsApplied).toEqual(['EASY_PER_REPO_CAP']);
      expect(calculatePoints(input({ practice: true, userLevel: 1, issueLevel: 1, tier: 'EASY', basePoints: 10, stars: 1, practiceScored: 1 })).breakdown.capsApplied).toEqual(['PRACTICE_REPO_CAP']);
    });
  });
});

describe('repoMultiplier', () => {
  it.each([
    [0, 0.5],
    [99, 0.5],
    [100, 1],
    [4999, 1],
    [5000, 1.5],
    [200000, 1.5],
  ])('%i stars → ×%f', (stars, multiplier) => {
    expect(repoMultiplier(stars)).toBe(multiplier);
  });
});
