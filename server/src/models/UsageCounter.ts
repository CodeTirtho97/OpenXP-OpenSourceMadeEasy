import { Schema, model } from 'mongoose';

/** One document per user per UTC day; counts the metered actions (plan quotas, §7A A.12). */
const usageSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  day: { type: String, required: true }, // YYYY-MM-DD (UTC)
  counters: {
    freshFetches: { type: Number },
    prSyncs: { type: Number },
    gsocRefreshes: { type: Number },
  },
  expireAt: { type: Date, required: true }, // TTL: old counters clean themselves up
});

usageSchema.index({ userId: 1, day: 1 }, { unique: true });
usageSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export const UsageCounter = model('UsageCounter', usageSchema);
