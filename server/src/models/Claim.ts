import { Schema, model, type InferSchemaType } from 'mongoose';

export const CLAIM_STATES = ['WATCHING', 'COMMENTED', 'ASSIGNED', 'PR_OPEN', 'CHANGES_REQUESTED', 'MERGED', 'CLOSED'] as const;
export type ClaimState = (typeof CLAIM_STATES)[number];

/** States the user moves by hand; the PR states are set by PR sync (slice 11). */
export const MANUAL_STATES: ClaimState[] = ['WATCHING', 'COMMENTED', 'ASSIGNED'];
/** Claims that count toward the plan's maxActiveClaims (saved/watching issues are free). */
export const ACTIVE_STATES: ClaimState[] = ['COMMENTED', 'ASSIGNED', 'PR_OPEN', 'CHANGES_REQUESTED'];

const claimSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    issueId: { type: Schema.Types.ObjectId, ref: 'Issue', required: true },
    state: { type: String, enum: CLAIM_STATES, required: true },
    // Copied at claim time; never changes, even if the issue is reclassified (plan §10.2)
    locked: {
      type: new Schema({ level: Number, tier: String, basePoints: Number, userLevel: Number }, { _id: false }),
      required: true,
    },
    // Snapshot so the tracker still works if the issue is cleaned up later
    issueRef: {
      type: new Schema({ title: String, url: String, repoFullName: String, number: Number, nodeId: String, stars: Number }, { _id: false }),
      required: true,
    },
    // by: who moved it there: 'claim' (the Claim button), 'you' (by hand), 'check' (GitHub evidence), 'sync' (PR sync)
    history: { type: [new Schema({ state: String, at: Date, by: String }, { _id: false })], default: [] },
    // What GitHub shows for each step (tracker/claimCheck.ts): your comment, the go-ahead, your PR. Null until checked.
    evidence: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

claimSchema.index({ userId: 1, issueId: 1 }, { unique: true });
claimSchema.index({ userId: 1, state: 1 });

export type ClaimFields = InferSchemaType<typeof claimSchema>;
export const Claim = model('Claim', claimSchema);
