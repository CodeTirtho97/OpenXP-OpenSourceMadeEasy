import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User } from '../../src/models/User.js';
import { PullRequest } from '../../src/models/PullRequest.js';
import { awardPullRequest } from '../../src/scoring/award.js';

let mongod: MongoMemoryServer;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

let userId: Types.ObjectId;
beforeEach(async () => {
  await User.deleteMany({});
  await PullRequest.deleteMany({});
  const user = await User.create({ githubId: 1, login: 'octo' });
  userId = user._id;
});

let counter = 0;
const addPr = (over: Record<string, unknown> = {}) =>
  PullRequest.create({
    userId,
    repoFullName: 'acme/widgets',
    number: ++counter,
    url: 'https://github.com/acme/widgets/pull/1',
    title: 'Fix a thing',
    state: 'MERGED',
    mergedAt: new Date(Date.UTC(2026, 10, counter)),
    ...over,
  });

const lock = (level: number, tier: 'EASY' | 'MEDIUM' | 'HARD', basePoints: number, userLevel = level) => ({ level, tier, basePoints, userLevel });
const repo = (over: Record<string, unknown> = {}) => ({ fullName: 'acme/widgets', owner: 'acme', stars: 1000, isPractice: false, ...over });
const totals = async () => {
  const u = await User.findById(userId);
  return { totalPoints: u?.totalPoints, level: u?.level };
};

describe('awardPullRequest', () => {
  it('awards points once, stores the breakdown and updates the user', async () => {
    const pr = await addPr();
    const r = await awardPullRequest({ prId: pr._id, locked: lock(1, 'MEDIUM', 20), repo: repo() });
    expect(r).toMatchObject({ awarded: true, points: 20 + 25 }); // 20 * 1.0 + first PR in org
    const saved = await PullRequest.findById(pr._id);
    expect(saved?.pointsAwarded).toBe(45);
    expect(saved?.awardedAt).toBeInstanceOf(Date);
    expect(saved?.pointsBreakdown?.bonuses).toHaveLength(1);
    expect(await totals()).toEqual({ totalPoints: 45, level: 1 });
  });

  it('levels the user up when points cross a threshold and says so', async () => {
    await User.updateOne({ _id: userId }, { $set: { totalPoints: 90 } });
    // recompute is derived from PRs, so seed an earlier awarded PR worth 90
    await addPr({ awardedAt: new Date(), pointsAwarded: 90, repoFullName: 'other/repo', scoring: { level: 1, tier: 'MEDIUM', userLevel: 1, isPractice: false } });
    const pr = await addPr({ repoFullName: 'acme/widgets' });
    const r = await awardPullRequest({ prId: pr._id, locked: lock(1, 'EASY', 10), repo: repo() });
    expect(r).toMatchObject({ awarded: true, leveledUp: true, newLevel: 2 });
    expect(await totals()).toEqual({ totalPoints: 90 + 10 * 1 + 25, level: 2 });
  });

  it('is idempotent: awarding the same PR again does nothing', async () => {
    const pr = await addPr();
    await awardPullRequest({ prId: pr._id, locked: lock(1, 'MEDIUM', 20), repo: repo() });
    const again = await awardPullRequest({ prId: pr._id, locked: lock(1, 'MEDIUM', 20), repo: repo() });
    expect(again).toEqual({ awarded: false, reason: 'ALREADY_AWARDED' });
    expect((await totals()).totalPoints).toBe(45);
  });

  it('credits the user once when the same PR is awarded in parallel (plan §10.5)', async () => {
    const pr = await addPr();
    const results = await Promise.all(
      Array.from({ length: 8 }, () => awardPullRequest({ prId: pr._id, locked: lock(1, 'MEDIUM', 20), repo: repo() })),
    );
    expect(results.filter((r) => r.awarded)).toHaveLength(1);
    expect((await totals()).totalPoints).toBe(45);
  });

  it('does not award an unmerged PR', async () => {
    const pr = await addPr({ state: 'OPEN', mergedAt: undefined });
    expect(await awardPullRequest({ prId: pr._id, locked: lock(1, 'EASY', 10), repo: repo() })).toEqual({ awarded: false, reason: 'NOT_MERGED' });
    expect((await totals()).totalPoints).toBe(0);
  });

  it('reports a missing PR', async () => {
    expect(await awardPullRequest({ prId: new Types.ObjectId(), locked: lock(1, 'EASY', 10), repo: repo() })).toEqual({ awarded: false, reason: 'NOT_FOUND' });
  });

  it('marks a PR that legitimately scores 0 as awarded so it is never re-scored', async () => {
    await User.updateOne({ _id: userId }, { $set: { level: 3 } });
    const pr = await addPr({ isDocsOnly: true });
    const r = await awardPullRequest({ prId: pr._id, locked: lock(3, 'EASY', 50, 3), repo: repo() });
    expect(r).toMatchObject({ awarded: true, points: 0 });
    expect((await PullRequest.findById(pr._id))?.awardedAt).toBeInstanceOf(Date);
  });

  describe('uses the user history', () => {
    it('gives the repeat-repo bonus on the 2nd merged PR in a repo, and not on the 3rd', async () => {
      const [a, b, c] = [await addPr(), await addPr(), await addPr()];
      const pts: number[] = [];
      for (const pr of [a, b, c]) {
        const r = await awardPullRequest({ prId: pr._id, locked: lock(3, 'MEDIUM', 80), repo: repo() });
        pts.push(r.awarded ? r.points : -1);
      }
      expect(pts).toEqual([80 + 25, 80 + 80, 80]); // first in org; repeat; plain
    });

    it('caps the 4th EASY PR in the same repo at the same user level', async () => {
      const prs = [await addPr(), await addPr(), await addPr(), await addPr()];
      const pts: number[] = [];
      for (const pr of prs) {
        const r = await awardPullRequest({ prId: pr._id, locked: lock(3, 'EASY', 50), repo: repo() });
        pts.push(r.awarded ? r.points : -1);
      }
      expect(pts).toEqual([50 + 25, 50 + 50, 50, 0]);
    });

    it('scores the practice repo once only', async () => {
      const [a, b] = [await addPr({ repoFullName: 'firstcontributions/first-contributions' }), await addPr({ repoFullName: 'firstcontributions/first-contributions' })];
      const practice = repo({ fullName: 'firstcontributions/first-contributions', owner: 'firstcontributions', isPractice: true });
      const r1 = await awardPullRequest({ prId: a._id, locked: lock(1, 'EASY', 10), repo: practice });
      const r2 = await awardPullRequest({ prId: b._id, locked: lock(1, 'EASY', 10), repo: practice });
      expect([r1, r2].map((r) => (r.awarded ? r.points : -1))).toEqual([10, 0]);
      expect((await totals()).totalPoints).toBe(10);
    });

    it('treats org names case-insensitively', async () => {
      const [a, b] = [await addPr({ repoFullName: 'Acme/one' }), await addPr({ repoFullName: 'acme/two' })];
      await awardPullRequest({ prId: a._id, locked: lock(2, 'MEDIUM', 40), repo: repo({ fullName: 'Acme/one', owner: 'Acme' }) });
      const r = await awardPullRequest({ prId: b._id, locked: lock(2, 'MEDIUM', 40), repo: repo({ fullName: 'acme/two', owner: 'acme' }) });
      expect(r).toMatchObject({ points: 40 }); // no first-in-org bonus the second time
    });

    it("never mixes in another user's history", async () => {
      const other = await User.create({ githubId: 2, login: 'someone' });
      await addPr({ userId: other._id, awardedAt: new Date(), pointsAwarded: 100, scoring: { level: 3, tier: 'EASY', userLevel: 3, isPractice: false } });
      const pr = await addPr();
      const r = await awardPullRequest({ prId: pr._id, locked: lock(3, 'MEDIUM', 80), repo: repo() });
      expect(r).toMatchObject({ points: 80 + 25 }); // still first in org for *this* user
    });
  });

  it("derives the user's totals from their awarded PRs (self-healing)", async () => {
    await User.updateOne({ _id: userId }, { $set: { totalPoints: 99999, level: 7 } }); // corrupted
    const pr = await addPr();
    await awardPullRequest({ prId: pr._id, locked: lock(1, 'MEDIUM', 20), repo: repo() });
    expect(await totals()).toEqual({ totalPoints: 45, level: 1 });
  });
});
