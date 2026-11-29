import { Schema, model, type InferSchemaType } from 'mongoose';

export type FetchStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';
export type FetchStep = 'queued' | 'repos' | 'issues' | 'details' | 'competition' | 'classify' | 'done';

/** One per distinct search (shared by all users). `updatedAt` doubles as the job heartbeat. */
const fetchCacheSchema = new Schema(
  {
    searchKey: { type: String, required: true, unique: true },
    status: { type: String, enum: ['PENDING', 'RUNNING', 'DONE', 'FAILED'], required: true },
    step: { type: String, default: 'queued' },
    filters: {
      type: new Schema({ languages: [String], minStars: Number, topics: [String] }, { _id: false }),
    },
    fetchedAt: { type: Date },
    /** Set once early (unrefined) results are stored, before the job finishes. */
    partialAt: { type: Date },
    repoIds: { type: [Schema.Types.ObjectId], default: [] },
    counts: { type: new Schema({ repos: Number, issues: Number, searchCalls: Number }, { _id: false }) },
    /** What the repo search saw: GitHub's match count (a floor) and the repos it read, for the progress panel */
    progress: { type: new Schema({ reposOnGitHub: Number, reposSeen: Number }, { _id: false }) },
    /** How long the last fetch took, start to finish */
    durationMs: { type: Number },
    error: { type: String },
    startedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export type FetchCacheFields = InferSchemaType<typeof fetchCacheSchema>;
export const FetchCache = model('FetchCache', fetchCacheSchema);
