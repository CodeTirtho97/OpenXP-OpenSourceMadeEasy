import { Schema, model, type InferSchemaType } from 'mongoose';

/** A pull request a player pasted into their Watchlist (any repo, any author). Its state is re-checked on GitHub. */
const watchedPrSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    repoFullName: { type: String, required: true }, // as GitHub spells it
    repoLower: { type: String, required: true },
    number: { type: Number, required: true },
    url: { type: String, required: true },
    title: { type: String, required: true },
    state: { type: String, enum: ['OPEN', 'DRAFT', 'MERGED', 'CLOSED'], required: true },
    author: { type: String },
    comments: { type: Number, default: 0 },
    changedFiles: { type: Number },
    mergedAt: { type: Date },
    prUpdatedAt: { type: Date },
    /** When GitHub was last asked; refreshes inside the recheck cooldown are skipped. */
    checkedAt: { type: Date, required: true },
    /** Set when GitHub no longer finds the PR (deleted, or the repo went private). */
    unavailable: { type: Boolean, default: false },
  },
  { timestamps: true },
);

watchedPrSchema.index({ userId: 1, repoLower: 1, number: 1 }, { unique: true });

export type WatchedPrFields = InferSchemaType<typeof watchedPrSchema>;
export const WatchedPr = model('WatchedPr', watchedPrSchema);
