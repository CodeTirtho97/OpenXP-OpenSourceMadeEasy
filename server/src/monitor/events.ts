import mongoose from 'mongoose';
import { SystemEvent, type EventKind } from '../models/SystemEvent.js';

const KEEP_DAYS = 90;
/** At most this many errors are stored per hour; a burst (e.g. a crash loop) can't flood the database. */
const MAX_ERRORS_PER_HOUR = 30;
/** Events that happen while the database is down wait here (oldest dropped past this) and are written on reconnect. */
const MAX_PENDING = 20;

type NewEvent = { kind: EventKind; message: string; source?: string; detail?: string; durationMs?: number; from?: Date; at?: Date };

const pending: NewEvent[] = [];
let windowStart = 0;
let errorsInWindow = 0;
let suppressed = 0;

const doc = (e: NewEvent) => {
  const at = e.at ?? new Date();
  return { ...e, at, message: e.message.slice(0, 500), detail: e.detail?.slice(0, 1000), expireAt: new Date(at.getTime() + KEEP_DAYS * 86_400_000) };
};

/** Lets an error through unless this hour's allowance is used up. A note about skipped ones rides on the next stored error. */
function allowError(e: NewEvent): NewEvent | null {
  const now = Date.now();
  if (now - windowStart > 3600_000) {
    windowStart = now;
    errorsInWindow = 0;
  }
  if (errorsInWindow >= MAX_ERRORS_PER_HOUR) {
    suppressed++;
    return null;
  }
  errorsInWindow++;
  if (!suppressed) return e;
  const note = `${suppressed} more error(s) in the previous hour were not stored`;
  suppressed = 0;
  return { ...e, detail: e.detail ? `${e.detail} | ${note}` : note };
}

/**
 * Stores a system event for the control center. Never throws and never waits on the caller:
 * logging must not break the request that hit the error.
 */
export function recordEvent(e: NewEvent): void {
  const allowed = e.kind === 'error' ? allowError(e) : e;
  if (!allowed) return;
  if (mongoose.connection.readyState !== 1) {
    pending.push(doc(allowed) as NewEvent);
    if (pending.length > MAX_PENDING) pending.shift();
    return;
  }
  SystemEvent.create(doc(allowed)).catch(() => undefined);
}

/** Writes events that waited for the database (call on connect). */
export async function flushPendingEvents(): Promise<void> {
  if (!pending.length || mongoose.connection.readyState !== 1) return;
  const batch = pending.splice(0);
  await SystemEvent.insertMany(batch.map(doc)).catch(() => undefined);
}

/** A short " | "-joined stack (first lines), for an event's detail. */
export const shortStack = (err: unknown) => (err as Error)?.stack?.split('\n').slice(1, 4).map((l) => l.trim()).join(' | ');

/** Test helper: forget the hourly allowance and anything waiting. */
export function resetEventLimits() {
  windowStart = 0;
  errorsInWindow = 0;
  suppressed = 0;
  pending.splice(0);
}
