import { Schema, model, type InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    githubId: { type: Number, required: true, unique: true },
    login: { type: String, required: true },
    avatarUrl: { type: String, default: '' },
    preferredLangs: { type: [String], default: [] },
    weeklyGoal: { type: Number, default: 1, min: 0 },
    totalPoints: { type: Number, default: 0 },
    level: { type: Number, default: 1 },
    lastPrSyncAt: { type: Date },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = model('User', userSchema);
