import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * Shared across all users. Holds a snapshot of the repo fields used for filtering/sorting, so the
 * feed is a single Issue.find() with no $lookup (refreshed whenever the repo's stats change).
 */
const repoSnapshotSchema = new Schema(
  {
    fullName: String,
    owner: String,
    stars: Number,
    forks: Number,
    license: String,
    primaryLanguage: String,
    topLanguages: [String],
    detectedTech: [String],
    pushedAt: Date,
    health: Number,
    mergeRate: Number,
    medianReplyHours: Number,
    hasContributing: Boolean,
    hasCoc: Boolean,
    hasCi: Boolean,
    aiPolicy: String,
    isPractice: Boolean,
    contributingUrl: String,
  },
  { _id: false },
);

const issueSchema = new Schema(
  {
    nodeId: { type: String, required: true, unique: true },
    repoId: { type: Schema.Types.ObjectId, ref: 'Repo', required: true },
    number: { type: Number, required: true },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    url: { type: String, required: true },
    state: { type: String, enum: ['open', 'closed'], default: 'open' },
    rawLabels: { type: [String], default: [] },
    labels: { type: [String], default: [] },
    commentsCount: { type: Number, default: 0 },
    claimComments: { type: Number, default: 0 },
    linkedPrAttempts: { type: Number, default: 0 },
    isAssigned: { type: Boolean, default: false },
    createdAtGh: { type: Date },
    updatedAtGh: { type: Date },
    // Extra GitHub data kept for later features
    authorLogin: { type: String },
    authorAssociation: { type: String },
    reactionsCount: { type: Number, default: 0 },
    milestone: { type: String },
    isLocked: { type: Boolean, default: false },
    complexity: { type: Number, default: 0 },
    level: { type: Number, default: 1 },
    tier: { type: String, enum: ['EASY', 'MEDIUM', 'HARD'], default: 'EASY' },
    difficultySource: { type: String, enum: ['AUTO', 'MAINTAINER'], default: 'AUTO' },
    isDocsOnly: { type: Boolean, default: false },
    /** Kinds of work (docs, bugs, … or other), from labels or else the title; see workKinds */
    work: { type: [String], default: undefined },
    basePoints: { type: Number, default: 0 },
    lastCheckedAt: { type: Date },
    competitionCheckedAt: { type: Date },
    repo: { type: repoSnapshotSchema },
  },
  { timestamps: true },
);

// Every index costs disk space and slows each write, so keep only the ones a query uses.
// (Old indexes are dropped at start-up by syncIssueIndexes in index.ts.)
issueSchema.index({ repoId: 1, number: 1 }); // a repo's issues; a PR's "closes #N" lookup
issueSchema.index({ repoId: 1, state: 1, level: 1, createdAtGh: -1 }); // the feed's main query
issueSchema.index({ state: 1, level: 1, createdAtGh: -1 }); // suggestions across all searches
issueSchema.index({ lastCheckedAt: 1 }); // pruning stale issues

export type IssueFields = InferSchemaType<typeof issueSchema>;
export const Issue = model('Issue', issueSchema);
