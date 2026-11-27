import { Schema, model, type InferSchemaType } from 'mongoose';

/** Shared across all users (public data). */
const repoSchema = new Schema(
  {
    nodeId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true, unique: true },
    fullNameLower: { type: String, required: true, unique: true },
    owner: { type: String, required: true },
    description: { type: String },
    stars: { type: Number, default: 0 },
    forks: { type: Number, default: 0 },
    contributorsCount: { type: Number },
    license: { type: String },
    primaryLanguage: { type: String },
    languages: { type: [new Schema({ name: String, bytes: Number }, { _id: false })], default: [] },
    topics: { type: [String], default: [] },
    detectedTech: { type: [String], default: [] },
    pushedAt: { type: Date },
    isArchived: { type: Boolean, default: false },
    hasContributing: { type: Boolean, default: false },
    hasCoc: { type: Boolean, default: false },
    hasCi: { type: Boolean, default: false },
    hasDocsFolder: { type: Boolean },
    contributingUrl: { type: String },
    aiPolicy: { type: String, enum: ['NONE', 'MENTIONED', 'UNKNOWN'], default: 'UNKNOWN' },
    mergeRate: { type: Number },
    medianReplyHours: { type: Number },
    health: { type: Number }, // unknown until stats are fetched
    isPractice: { type: Boolean, default: false },
    // Extra GitHub data kept for later features
    openIssuesCount: { type: Number },
    homepage: { type: String },
    defaultBranch: { type: String },
    hasDiscussions: { type: Boolean },
    createdAtGh: { type: Date },
    statsRefreshedAt: { type: Date },
  },
  { timestamps: true },
);

repoSchema.pre('validate', function () {
  if (this.fullName) this.fullNameLower = this.fullName.toLowerCase();
});

export type RepoFields = InferSchemaType<typeof repoSchema>;
export const Repo = model('Repo', repoSchema);
