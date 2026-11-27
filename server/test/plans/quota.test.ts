import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { UsageCounter } from '../../src/models/UsageCounter.js';
import { consume, nextUtcMidnight, usageToday, utcDay } from '../../src/plans/quota.js';
import { startDb } from '../helpers.js';

let stop: () => Promise<void>;
beforeAll(async () => {
  stop = await startDb();
  await UsageCounter.syncIndexes();
});
afterAll(() => stop());
beforeEach(() => UsageCounter.deleteMany({}));

const NOW = new Date('2026-11-27T15:30:00Z');

describe('consume', () => {
  it('counts up to the limit, then refuses', async () => {
    const user = new Types.ObjectId();
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await consume(user, 'freshFetches', 3, NOW));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results.map((r) => r.used)).toEqual([1, 2, 3, 3]);
    expect(results[0].resetsAt.toISOString()).toBe('2026-11-28T00:00:00.000Z');
  });

  it('allows exactly the limit under concurrency (20 parallel, limit 10)', async () => {
    const user = new Types.ObjectId();
    const results = await Promise.all(Array.from({ length: 20 }, () => consume(user, 'freshFetches', 10, NOW)));
    expect(results.filter((r) => r.allowed)).toHaveLength(10);
    expect((await usageToday(user, NOW)).freshFetches).toBe(10);
  });

  it('never blocks unlimited (null) but still counts', async () => {
    const user = new Types.ObjectId();
    for (let i = 0; i < 15; i++) expect((await consume(user, 'freshFetches', null, NOW)).allowed).toBe(true);
    expect((await usageToday(user, NOW)).freshFetches).toBe(15);
  });

  it('keeps separate counters per key and per user', async () => {
    const [a, b] = [new Types.ObjectId(), new Types.ObjectId()];
    await consume(a, 'freshFetches', 1, NOW);
    expect((await consume(a, 'prSyncs', 1, NOW)).allowed).toBe(true); // other key on the same day doc
    expect((await consume(a, 'freshFetches', 1, NOW)).allowed).toBe(false);
    expect((await consume(b, 'freshFetches', 1, NOW)).allowed).toBe(true);
  });

  it('rolls over at 00:00 UTC', async () => {
    const user = new Types.ObjectId();
    expect((await consume(user, 'freshFetches', 1, new Date('2026-11-27T23:59:00Z'))).allowed).toBe(true);
    expect((await consume(user, 'freshFetches', 1, new Date('2026-11-27T23:59:30Z'))).allowed).toBe(false);
    expect((await consume(user, 'freshFetches', 1, new Date('2026-11-28T00:00:01Z'))).allowed).toBe(true);
  });

  it('sets an expiry so old counters clean themselves up', async () => {
    const user = new Types.ObjectId();
    await consume(user, 'freshFetches', 5, NOW);
    const doc = await UsageCounter.findOne({ userId: user });
    expect(doc?.day).toBe('2026-11-27');
    expect(doc!.expireAt.getTime()).toBeGreaterThan(nextUtcMidnight(NOW).getTime());
  });
});

describe('helpers', () => {
  it('utcDay and nextUtcMidnight use UTC', () => {
    expect(utcDay(new Date('2026-11-27T23:59:59Z'))).toBe('2026-11-27');
    expect(nextUtcMidnight(new Date('2026-12-31T10:00:00Z')).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });
  it('usageToday is all zeros for a new user', async () => {
    expect(await usageToday(new Types.ObjectId(), NOW)).toEqual({ freshFetches: 0, prSyncs: 0, gsocRefreshes: 0 });
  });
});
