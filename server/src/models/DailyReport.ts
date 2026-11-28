import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * One summary per finished UTC day, written once shortly after midnight (src/monitor/daily.ts).
 * Kept for a year; the control center shows the last 30.
 */
const dailyReportSchema = new Schema(
  {
    day: { type: String, required: true, unique: true }, // YYYY-MM-DD (UTC)
    players: { type: Number, required: true }, // accounts that existed at the end of the day
    newPlayers: { type: Number, required: true },
    activePlayers: { type: Number, required: true }, // signed in or used a metered feature that day
    searches: { type: Number, required: true }, // fresh GitHub searches (metered)
    searchesFailed: { type: Number, required: true },
    prSyncs: { type: Number, required: true }, // manual syncs (sign-in syncs are free and not counted)
    claims: { type: Number, required: true },
    merges: { type: Number, required: true }, // merged PRs that were scored that day
    xpAwarded: { type: Number, required: true },
    errorCount: { type: Number, required: true },
    restarts: { type: Number, required: true },
    downtimeMinutes: { type: Number, required: true },
    dbSizeMb: { type: Number }, // when the report was written
    expireAt: { type: Date, required: true },
  },
  { timestamps: true },
);

dailyReportSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export type DailyReportFields = InferSchemaType<typeof dailyReportSchema>;
export const DailyReport = model('DailyReport', dailyReportSchema);
