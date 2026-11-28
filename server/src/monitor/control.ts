import mongoose from 'mongoose';
import { levelsConfig } from '../config/index.js';
import { DailyReport } from '../models/DailyReport.js';
import { SystemEvent } from '../models/SystemEvent.js';
import { User } from '../models/User.js';
import { effectivePlan } from '../plans/plans.js';
import { utcDay } from '../plans/quota.js';
import { runChecks, type Check, type CheckDeps, type CheckStatus } from './checks.js';
import { computeDayReport, type DayReport } from './daily.js';

/** A page load reuses data up to this old; the Refresh button asks for fresh data. */
const CACHE_MS = 5 * 60_000;
/** Even a forced refresh reuses data this fresh, so repeated clicks can't hammer the database or GitHub. */
const MIN_REFRESH_MS = 10_000;
const HISTORY_DAYS = 30;
const INCIDENTS = 50;
const DAY_MS = 86_400_000;

export interface ControlData {
  generatedAt: string;
  overall: CheckStatus;
  checks: Check[];
  today: DayReport | null;
  history: DayReport[];
  incidents: { id: string; kind: string; at: string; message: string; source: string | null; detail: string | null; durationMs: number | null; from: string | null }[];
  players: {
    total: number;
    active7d: number;
    new7d: number;
    byLevel: { level: number; name: string; count: number }[];
    byPlan: { free: number; pro: number; admin: number };
  } | null;
}

const worst = (checks: Check[]): CheckStatus => (checks.some((c) => c.status === 'down') ? 'down' : checks.some((c) => c.status === 'warn') ? 'warn' : 'ok');

async function players(deps: CheckDeps, now: number): Promise<ControlData['players']> {
  const weekAgo = new Date(now - 7 * DAY_MS);
  const [total, active7d, new7d, levels, plans] = await Promise.all([
    User.estimatedDocumentCount(),
    User.countDocuments({ lastLoginAt: { $gte: weekAgo } }),
    User.countDocuments({ createdAt: { $gte: weekAgo } }),
    User.aggregate<{ _id: number; n: number }>([{ $group: { _id: '$level', n: { $sum: 1 } } }]),
    User.find().select('githubId plan planExpiresAt').lean(),
  ]);
  const byPlan = { free: 0, pro: 0, admin: 0 };
  for (const u of plans) byPlan[effectivePlan(u, deps.config.adminIds)]++;
  return {
    total,
    active7d,
    new7d,
    byLevel: levelsConfig.levels.map((l) => ({ level: l.level, name: l.name, count: levels.find((x) => x._id === l.level)?.n ?? 0 })),
    byPlan,
  };
}

/** Builds everything the control center shows. Parts that need the database come back empty while it's down. */
export async function buildControlData(deps: CheckDeps, now = Date.now()): Promise<ControlData> {
  const dbUp = mongoose.connection.readyState === 1;
  const checks = await runChecks(deps, now);
  const [today, history, events, p] = dbUp
    ? await Promise.all([
        computeDayReport(utcDay(new Date(now))).catch(() => null),
        DailyReport.find().sort({ day: -1 }).limit(HISTORY_DAYS).select('-_id -__v -expireAt -createdAt -updatedAt').lean<DayReport[]>(),
        SystemEvent.find().sort({ at: -1 }).limit(INCIDENTS).lean(),
        players(deps, now).catch(() => null),
      ])
    : [null, [], [], null];
  return {
    generatedAt: new Date(now).toISOString(),
    overall: worst(checks),
    checks,
    today,
    history,
    incidents: events
      .map((e) => ({
        id: String(e._id),
        kind: e.kind,
        at: e.at.toISOString(),
        message: e.message,
        source: e.source ?? null,
        detail: e.detail ?? null,
        durationMs: e.durationMs ?? null,
        from: e.from ? e.from.toISOString() : null,
      })),
    players: p,
  };
}

let cached: { at: number; data: ControlData } | null = null;
let building: Promise<ControlData> | null = null;

/**
 * The control-center data, cached in memory: a normal load reuses it for 5 minutes; `fresh` rebuilds it
 * (unless the last build is under 10 seconds old). Concurrent requests share one build.
 */
export async function controlData(deps: CheckDeps, fresh: boolean, now = Date.now()): Promise<ControlData & { cached: boolean }> {
  const age = cached ? now - cached.at : Infinity;
  if (cached && (age < MIN_REFRESH_MS || (!fresh && age < CACHE_MS))) return { ...cached.data, cached: true };
  building ??= buildControlData(deps, now).finally(() => {
    building = null;
  });
  const data = await building;
  cached = { at: Date.parse(data.generatedAt), data };
  return { ...data, cached: false };
}

/** Test helper */
export function clearControlCache() {
  cached = null;
}
