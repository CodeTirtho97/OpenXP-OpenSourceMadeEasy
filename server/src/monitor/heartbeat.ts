import mongoose from 'mongoose';
import { SystemState } from '../models/SystemState.js';
import { ensureDailyReports } from './daily.js';
import { flushPendingEvents, recordEvent } from './events.js';

/** How often the server stamps "still alive" (one tiny write) and checks for a finished day to summarise. */
export const HEARTBEAT_MS = 5 * 60_000;
/** A gap since the last heartbeat longer than this, found at start-up, counts as downtime. */
export const DOWNTIME_AFTER_MS = 2 * HEARTBEAT_MS;
const DB_BLIP_MS = 30_000; // shorter database drops aren't worth an event

const HEARTBEAT = 'heartbeat';

/**
 * At start-up: if the last heartbeat is older than the threshold, the server was off in between, so store
 * a downtime event for that gap. Then record the start itself. Returns the downtime found (ms), if any.
 */
export async function recordStart(version: string, now = new Date()): Promise<number | null> {
  const last = await SystemState.findById(HEARTBEAT).lean();
  let gap: number | null = null;
  if (last && now.getTime() - last.at.getTime() > DOWNTIME_AFTER_MS) {
    gap = now.getTime() - last.at.getTime();
    recordEvent({ kind: 'downtime', message: 'The server was not running', from: last.at, durationMs: gap, at: now });
  }
  recordEvent({ kind: 'start', message: `Server started (v${version})`, at: now });
  await beat(now);
  return gap;
}

/** Records that the server is alive right now (gaps between beats reveal downtime). */
export async function beat(now = new Date()): Promise<void> {
  await SystemState.updateOne({ _id: HEARTBEAT }, { $set: { at: now } }, { upsert: true });
}

/** When the server last recorded a heartbeat, or null if it never has. */
export async function lastHeartbeat(): Promise<Date | null> {
  return (await SystemState.findById(HEARTBEAT).lean())?.at ?? null;
}

let started = false;

/**
 * Starts the monitor once the database is connected: records the start (and any downtime before it),
 * beats every 5 minutes, writes yesterday's daily report after midnight, and times database outages.
 * Everything is best-effort: a failure here never affects the app.
 */
export async function startMonitor(version: string, log: (m: string) => void = console.info): Promise<void> {
  if (started) return;
  started = true;
  await flushPendingEvents();
  const gap = await recordStart(version).catch(() => null);
  if (gap) log(`Monitor: the server was down for ${Math.round(gap / 60_000)} min before this start.`);
  await ensureDailyReports().catch(() => undefined);

  const timer = setInterval(() => {
    if (mongoose.connection.readyState !== 1) return;
    beat().catch(() => undefined);
    ensureDailyReports().catch(() => undefined);
  }, HEARTBEAT_MS);
  timer.unref();

  // Database outages: note when it drops, store how long it lasted once it's back
  let droppedAt: Date | null = null;
  mongoose.connection.on('disconnected', () => {
    droppedAt ??= new Date();
  });
  const back = () => {
    if (!droppedAt) return;
    const durationMs = Date.now() - droppedAt.getTime();
    const from = droppedAt;
    droppedAt = null;
    if (durationMs >= DB_BLIP_MS) recordEvent({ kind: 'db-down', message: 'Lost the database connection', from, durationMs });
    flushPendingEvents().catch(() => undefined);
  };
  mongoose.connection.on('reconnected', back);
  mongoose.connection.on('connected', back);
}
