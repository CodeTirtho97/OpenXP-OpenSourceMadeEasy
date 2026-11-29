import { describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import { allowedLevels, buildFeedFilter, feedParamsSchema, hasViewFilters } from '../../src/feed/feedQuery.js';

const parse = (q: Record<string, unknown>) => feedParamsSchema.parse({ searchKey: 'k', ...q });

describe('feedParamsSchema', () => {
  it('has sensible defaults', () => {
    expect(parse({})).toMatchObject({ sort: 'recommended', page: 1, size: 20, unassignedNoPr: true, showEasier: false, showLowHealth: false, levels: [], tiers: [] });
  });
  it('parses comma lists, repeated params, numbers and booleans from a query string', () => {
    const p = parse({ tiers: 'EASY,HARD', labels: ['bug', 'docs'], levels: '2,3', minStars: '100', showEasier: 'true', unassignedNoPr: 'false' });
    expect(p).toMatchObject({ tiers: ['EASY', 'HARD'], labels: ['bug', 'docs'], levels: [2, 3], minStars: 100, showEasier: true, unassignedNoPr: false });
  });
  it.each([[{ sort: 'random' }], [{ tiers: 'IMPOSSIBLE' }], [{ levels: '9' }], [{ minMergeRate: '2' }], [{ size: '500' }], [{ searchKey: '' }]])('rejects %j', (q) => {
    expect(feedParamsSchema.safeParse({ searchKey: 'k', ...q }).success).toBe(false);
  });
});

describe('allowedLevels', () => {
  it('own level + next level EASY (locked)', () => {
    expect(allowedLevels(3, false)).toEqual({ own: [3], easier: [], nextEasy: 4, nextEasyLocked: true });
  });
  it('Level-1 users get Level 2 EASY unlocked', () => {
    expect(allowedLevels(1, false)).toMatchObject({ nextEasy: 2, nextEasyLocked: false });
  });
  it('showEasier adds every lower level; the top level has no next level', () => {
    expect(allowedLevels(7, true)).toMatchObject({ own: [7], easier: [1, 2, 3, 4, 5, 6], nextEasy: null });
  });
});

describe('buildFeedFilter', () => {
  const ctx = { userLevel: 3, repoIds: [new Types.ObjectId()], now: new Date('2026-11-27T00:00:00Z') };
  const and = (q: Record<string, unknown>) => (buildFeedFilter(parse(q), ctx) as { $and: Record<string, unknown>[] }).$and;

  it('gates by level and applies the default exclusions', () => {
    const clauses = and({});
    expect(clauses).toContainEqual({ $or: [{ level: { $in: [3] } }, { level: 4, tier: 'EASY' }] });
    expect(clauses).toContainEqual({ isAssigned: false });
    expect(clauses).toContainEqual({ linkedPrAttempts: 0 });
    expect(clauses).toContainEqual({ $or: [{ 'repo.health': { $gte: 30 } }, { 'repo.health': null }] });
    expect(clauses).toContainEqual({ state: 'open' });
  });

  it('a levels filter can only narrow the allowed levels', () => {
    expect(and({ levels: '4' })).toContainEqual({ $or: [{ level: 4, tier: 'EASY' }] });
    expect(and({ levels: '6' })).toContainEqual({ _id: { $exists: false } }); // not allowed → nothing
  });

  it('a tier filter without EASY drops the next-level EASY issues', () => {
    expect(and({ tiers: 'HARD' })).toContainEqual({ $or: [{ level: { $in: [3] } }] });
  });

  it('turns every view filter into a clause', () => {
    const clauses = and({
      labels: 'bug',
      minStars: '10',
      maxStars: '500',
      licenses: 'MIT',
      pushedWithinDays: '30',
      maxReplyHours: '48',
      minMergeRate: '0.5',
      maxIssueAgeDays: '7',
      maxComments: '3',
      hasContributing: 'true',
      aiPolicy: 'NONE',
      tech: 'react',
      languages: 'Java',
      unassignedNoPr: 'false',
      showLowHealth: 'true',
    });
    expect(clauses).toEqual(
      expect.arrayContaining([
        { labels: { $in: ['bug'] } },
        { 'repo.stars': { $gte: 10 } },
        { 'repo.stars': { $lte: 500 } },
        { 'repo.license': { $in: ['MIT'] } },
        { 'repo.pushedAt': { $gte: new Date('2026-10-28T00:00:00Z') } },
        { 'repo.medianReplyHours': { $lte: 48 } },
        { 'repo.mergeRate': { $gte: 0.5 } },
        { createdAtGh: { $gte: new Date('2026-11-20T00:00:00Z') } },
        { commentsCount: { $lte: 3 } },
        { 'repo.hasContributing': true },
        { 'repo.aiPolicy': { $in: ['NONE'] } },
        { 'repo.detectedTech': { $in: ['react'] } },
        { 'repo.primaryLanguage': { $in: ['Java'] } },
      ]),
    );
    expect(clauses).not.toContainEqual({ isAssigned: false });
    expect(JSON.stringify(clauses)).not.toContain('repo.health');
  });

  it('a kind-of-work filter matches the stored kinds, and falls back to labels for issues classified before', () => {
    expect(and({ work: 'bugs,docs' })).toContainEqual({
      $or: [{ work: { $in: ['bugs', 'docs'] } }, { work: { $exists: false }, $or: [{ labels: { $in: ['bug'] } }, { labels: { $in: ['docs', 'typo'] } }, { isDocsOnly: true }] }],
    });
    // "other" (fits no kind) is a filter too; kinds known only from titles have no label fallback
    expect(and({ work: 'ui' })).toContainEqual({ $or: [{ work: { $in: ['ui'] } }] });
    expect(parse({ work: 'other' }).work).toEqual(['other']);
    expect(() => parse({ work: 'gardening' })).toThrow();
    expect(hasViewFilters(parse({ work: 'tests' }))).toBe(true);
  });

  it('knows when optional filters are active', () => {
    expect(hasViewFilters(parse({}))).toBe(false);
    expect(hasViewFilters(parse({ sort: 'stars', showEasier: 'true' }))).toBe(false); // sort/toggles aren't narrowing filters
    expect(hasViewFilters(parse({ labels: 'bug' }))).toBe(true);
  });
});
