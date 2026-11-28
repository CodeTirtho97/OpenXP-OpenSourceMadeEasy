import { Schema, model, type InferSchemaType } from 'mongoose';

const prSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    repoFullName: { type: String, required: true },
    repoOwner: { type: String, required: true }, // lower-cased owner, derived from repoFullName
    number: { type: Number, required: true },
    url: { type: String, required: true },
    title: { type: String, required: true },
    state: { type: String, enum: ['OPEN', 'CLOSED', 'MERGED'], required: true },
    mergedAt: { type: Date },
    claimId: { type: Schema.Types.ObjectId },
    verified: { type: Boolean, default: true },
    isDocsOnly: { type: Boolean, default: false },
    /** Merged by its own author: tracked, but scores 0 (a merge only proves the work when someone else makes it). */
    selfMerged: { type: Boolean, default: false },
    filesChanged: { type: Number },
    additions: { type: Number },
    deletions: { type: Number },
    pointsAwarded: { type: Number, default: 0 },
    awardedAt: { type: Date }, // set once, even when the PR scored 0
    pointsBreakdown: { type: Schema.Types.Mixed },
    // What was locked when it was scored; the history rules (EASY cap, practice cap) read this
    scoring: {
      type: new Schema({ level: Number, tier: String, userLevel: Number, isPractice: Boolean }, { _id: false }),
    },
    resumeBullet: { type: String },
    unclassified: { type: Boolean },
    /** The user picked the tier of an unclassified PR (allowed once). */
    tierChosen: { type: Boolean, default: false },
    /** Issues this PR says it closes (from its description), e.g. [{ repo: 'a/b', number: 12 }]. */
    closesRefs: { type: [new Schema({ repo: String, number: Number }, { _id: false })], default: [] },
    reviewState: { type: String }, // APPROVED | CHANGES_REQUESTED | COMMENTED (latest that matters)
    starsAtMerge: { type: Number },
    /** Set for merges claimed by commit (rebase/cherry-pick); number is then derived from the SHA. */
    commitSha: { type: String },
    syncedAt: { type: Date },
  },
  { timestamps: true },
);

prSchema.pre('validate', function () {
  if (this.repoFullName) this.repoOwner = this.repoFullName.split('/')[0].toLowerCase();
});
prSchema.index({ userId: 1, repoFullName: 1, number: 1 }, { unique: true });
prSchema.index({ userId: 1, mergedAt: -1 });

export type PullRequestDoc = InferSchemaType<typeof prSchema>;
export const PullRequest = model('PullRequest', prSchema);
