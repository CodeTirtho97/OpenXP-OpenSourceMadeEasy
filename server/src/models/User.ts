import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    githubId: { type: Number, required: true, unique: true },
    login: { type: String, required: true },
    avatarUrl: { type: String, default: '' },
    // AES-256-GCM encrypted OAuth token. Never selected by default and never sent to the client.
    tokenEnc: { type: String, select: false },
    tokenInvalid: { type: Boolean, default: false },
    // Only 'free' or 'pro' is stored; 'admin' comes from ADMIN_GITHUB_IDS so it can't be granted via the API.
    plan: { type: String, enum: ['free', 'pro'], default: 'free' },
    planExpiresAt: { type: Date },
    preferredLangs: { type: [String], default: [] },
    weeklyGoal: { type: Number, default: 1, min: 0 },
    // Settings → Your stack: optional frameworks/tools and kinds of work (suggest/interests.ts)
    preferredTech: { type: [String], default: [] },
    preferredWork: { type: [String], default: [] },
    // Repos the user follows (owner/name as GitHub spells it), shown together in Watching
    watchedRepos: { type: [String], default: [] },
    presets: { type: [new Schema({ name: String, query: String }, { _id: false })], default: [] },
    totalPoints: { type: Number, default: 0 },
    level: { type: Number, default: 1 },
    gsocCache: { type: new Schema({ count: Number, fetchedAt: Date }, { _id: false }) },
    lastPrSyncAt: { type: Date },
    lastLoginAt: { type: Date },
    firstSearchAt: { type: Date },
    onboardingDismissedAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.tokenEnc;
        delete ret.__v;
        return ret;
      },
    },
  },
);

export type UserFields = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<UserFields>;
export const User = model('User', userSchema);
