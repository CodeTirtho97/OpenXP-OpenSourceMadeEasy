import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * Things that happened to the system itself, for the admin control center:
 * - error:    a request crashed (500), an unhandled promise rejection, or a background PR sync failed
 * - start:    the server started
 * - downtime: the server was off (found on start, from the gap since the last heartbeat)
 * - db-down:  the database connection dropped and came back (written on reconnect, with how long it lasted)
 * Old events delete themselves after 90 days.
 */
export const EVENT_KINDS = ['error', 'start', 'downtime', 'db-down'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

const systemEventSchema = new Schema({
  kind: { type: String, enum: EVENT_KINDS, required: true },
  at: { type: Date, required: true },
  message: { type: String, required: true },
  /** Where it came from, e.g. "GET /api/feed" or "pr-sync" */
  source: { type: String },
  /** First lines of a stack trace, joined with " | " */
  detail: { type: String },
  /** For downtime and db-down: how long it lasted */
  durationMs: { type: Number },
  /** When the outage started (downtime, db-down) */
  from: { type: Date },
  expireAt: { type: Date, required: true },
});

systemEventSchema.index({ at: -1 });
systemEventSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export type SystemEventFields = InferSchemaType<typeof systemEventSchema>;
export const SystemEvent = model('SystemEvent', systemEventSchema);
