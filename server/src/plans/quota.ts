import type { Types } from 'mongoose';
import { UsageCounter } from '../models/UsageCounter.js';

export type QuotaKey = 'freshFetches' | 'prSyncs' | 'gsocRefreshes';
export const QUOTA_KEYS: QuotaKey[] = ['freshFetches', 'prSyncs', 'gsocRefreshes'];

export interface QuotaResult {
  allowed: boolean;
  used: number;
  limit: number | null;
  resetsAt: Date;
}

const DAY_MS = 24 * 3600 * 1000;

/** Today's date in UTC as "YYYY-MM-DD" (daily quotas reset at UTC midnight). */
export function utcDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** When the daily quotas next reset (the coming UTC midnight). */
export function nextUtcMidnight(now: Date = new Date()): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return new Date(d.getTime() + DAY_MS);
}

const isDuplicateKey = (err: unknown) => (err as { code?: number })?.code === 11000;

/**
 * Atomically uses one unit of a daily quota. The increment only happens if the counter is still
 * under the limit, so concurrent requests can never exceed it. `limit: null` = unlimited (still counted).
 */
export async function consume(userId: Types.ObjectId, key: QuotaKey, limit: number | null, now: Date = new Date()): Promise<QuotaResult> {
  const day = utcDay(now);
  const resetsAt = nextUtcMidnight(now);
  const path = `counters.${key}`;
  const underLimit = limit === null ? {} : { $or: [{ [path]: { $lt: limit } }, { [path]: { $exists: false } }] };

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const doc = await UsageCounter.findOneAndUpdate(
        { userId, day, ...underLimit },
        { $inc: { [path]: 1 }, $setOnInsert: { expireAt: new Date(resetsAt.getTime() + 2 * DAY_MS) } },
        { upsert: true, returnDocument: 'after' },
      ).lean();
      return { allowed: true, used: doc?.counters?.[key] ?? 1, limit, resetsAt };
    } catch (err) {
      // Duplicate key = today's doc exists but the filter didn't match (at the limit), or two first
      // requests raced to create it. Re-check: if we're at the limit, deny; otherwise retry.
      if (!isDuplicateKey(err)) throw err;
      const current = await UsageCounter.findOne({ userId, day }).lean();
      const used = current?.counters?.[key] ?? 0;
      if (limit !== null && used >= limit) return { allowed: false, used, limit, resetsAt };
    }
  }
  const current = await UsageCounter.findOne({ userId, day }).lean();
  return { allowed: false, used: current?.counters?.[key] ?? 0, limit, resetsAt };
}

/** Today's usage for every metered key (0 when unused). */
export async function usageToday(userId: Types.ObjectId, now: Date = new Date()): Promise<Record<QuotaKey, number>> {
  const doc = await UsageCounter.findOne({ userId, day: utcDay(now) }).lean();
  return {
    freshFetches: doc?.counters?.freshFetches ?? 0,
    prSyncs: doc?.counters?.prSyncs ?? 0,
    gsocRefreshes: doc?.counters?.gsocRefreshes ?? 0,
  };
}
