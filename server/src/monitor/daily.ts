import { Claim } from '../models/Claim.js';
import { DailyReport } from '../models/DailyReport.js';
import { FetchCache } from '../models/FetchCache.js';
import { PullRequest } from '../models/PullRequest.js';
import { SystemEvent } from '../models/SystemEvent.js';
import { UsageCounter } from '../models/UsageCounter.js';
import { User } from '../models/User.js';
import { databaseSize } from '../dbStats.js';
import { utcDay } from '../plans/quota.js';

const DAY_MS = 86_400_000;
const KEEP_DAYS = 365;
/** On start-up and with each heartbeat, missing reports are filled in for up to this many past days. */
const BACKFILL_DAYS = 7;

export type DayReport = {
  day: string;
  players: number;
  newPlayers: number;
  activePlayers: number;
  searches: number;
  searchesFailed: number;
  prSyncs: number;
  claims: number;
  merges: number;
  xpAwarded: number;
  errorCount: number;
  restarts: number;
  downtimeMinutes: number;
  dbSizeMb?: number | null;
};

/** [start, end) of a UTC day. */
export function dayRange(day: string) {
  const start = new Date(`${day}T00:00:00Z`);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** Outage time inside the window, for events that carry `from` + `durationMs` (clipped to the window). */
function minutesInside(events: { from?: Date | null; at: Date; durationMs?: number | null }[], start: Date, end: Date) {
  let ms = 0;
  for (const e of events) {
    const to = e.at.getTime();
    const from = e.from ? e.from.getTime() : to - (e.durationMs ?? 0);
    ms += Math.max(0, Math.min(to, end.getTime()) - Math.max(from, start.getTime()));
  }
  return Math.round(ms / 60_000);
}

/**
 * The numbers for one UTC day (a finished day, or today so far). A handful of small range queries:
 * cheap enough to run once a day, or when the admin opens or refreshes the control center.
 */
export async function computeDayReport(day: string): Promise<DayReport> {
  const { start, end } = dayRange(day);
  const inDay = { $gte: start, $lt: end };
  const [players, newPlayers, signedIn, usage, searchesFailed, claims, awarded, events, outages] = await Promise.all([
    User.countDocuments({ createdAt: { $lt: end } }),
    User.countDocuments({ createdAt: inDay }),
    User.find({ lastLoginAt: inDay }).select('_id').lean(),
    UsageCounter.find({ day }).select('userId counters').lean(),
    FetchCache.countDocuments({ status: 'FAILED', updatedAt: inDay }),
    Claim.countDocuments({ createdAt: inDay }),
    PullRequest.aggregate<{ n: number; xp: number }>([{ $match: { awardedAt: inDay } }, { $group: { _id: null, n: { $sum: 1 }, xp: { $sum: '$pointsAwarded' } } }]),
    SystemEvent.aggregate<{ _id: string; n: number }>([{ $match: { at: inDay, kind: { $in: ['error', 'start'] } } }, { $group: { _id: '$kind', n: { $sum: 1 } } }]),
    // Outages that overlap the day (an outage is stored when it ends, so look a little past the day too)
    SystemEvent.find({ kind: { $in: ['downtime', 'db-down'] }, at: { $gte: start, $lt: new Date(end.getTime() + 30 * DAY_MS) } })
      .select('at from durationMs')
      .lean(),
  ]);
  const active = new Set([...signedIn.map((u) => String(u._id)), ...usage.map((u) => String(u.userId))]);
  const count = (kind: string) => events.find((e) => e._id === kind)?.n ?? 0;
  return {
    day,
    players,
    newPlayers,
    activePlayers: active.size,
    searches: usage.reduce((t, u) => t + (u.counters?.freshFetches ?? 0), 0),
    searchesFailed,
    prSyncs: usage.reduce((t, u) => t + (u.counters?.prSyncs ?? 0), 0),
    claims,
    merges: awarded[0]?.n ?? 0,
    xpAwarded: awarded[0]?.xp ?? 0,
    errorCount: count('error'),
    restarts: count('start'),
    downtimeMinutes: minutesInside(outages, start, end),
  };
}

/** Writes the reports for finished days that don't have one yet (the last few days). Returns the days written. */
export async function ensureDailyReports(now = new Date()): Promise<string[]> {
  const today = utcDay(now);
  const days = Array.from({ length: BACKFILL_DAYS }, (_, i) => utcDay(new Date(now.getTime() - (i + 1) * DAY_MS)));
  const have = new Set((await DailyReport.find({ day: { $in: days } }).select('day').lean()).map((r) => r.day));
  const missing = days.filter((d) => !have.has(d) && d < today);
  if (!missing.length) return [];

  // Only back-fill days after the first account existed (an empty database has nothing to report)
  const first = await User.findOne().sort({ createdAt: 1 }).select('createdAt').lean();
  if (!first?.createdAt) return [];
  const firstDay = utcDay(first.createdAt);
  const size = await databaseSize().catch(() => null);

  const written: string[] = [];
  for (const day of missing.filter((d) => d >= firstDay)) {
    const report = await computeDayReport(day);
    const ok = await DailyReport.updateOne(
      { day },
      { $setOnInsert: { ...report, dbSizeMb: size ? Math.round(size.usedMb * 100) / 100 : null, expireAt: new Date(dayRange(day).end.getTime() + KEEP_DAYS * DAY_MS) } },
      { upsert: true },
    ).catch(() => null);
    if (ok?.upsertedCount) written.push(day);
  }
  return written;
}
