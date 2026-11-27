import type { Types } from 'mongoose';
import { PullRequest } from '../models/PullRequest.js';
import type { PointsHistory } from './points.js';

export interface PriorPr {
  repoFullName: string;
  repoOwner: string;
  pointsAwarded: number;
  scoring?: { tier?: string | null; userLevel?: number | null; isPractice?: boolean | null } | null;
}

const lower = (s: string) => s.toLowerCase();

/** Builds the history object calculatePoints needs from the user's earlier, already-awarded PRs. */
export function historyFrom(rows: PriorPr[]): PointsHistory {
  return {
    practiceScored: rows.filter((r) => r.scoring?.isPractice && r.pointsAwarded > 0).length,
    easyInRepoAtLevel: (repoFullName, userLevel) =>
      rows.filter((r) => lower(r.repoFullName) === lower(repoFullName) && r.scoring?.tier === 'EASY' && r.scoring?.userLevel === userLevel).length,
    isFirstInOrg: (owner) => !rows.some((r) => lower(r.repoOwner) === lower(owner)),
    mergedInRepo: (repoFullName) => rows.filter((r) => lower(r.repoFullName) === lower(repoFullName)).length,
  };
}

/** The user's earlier awarded PRs (all of them count, including ones that scored 0), optionally only those merged before a date. */
export async function loadHistory(userId: Types.ObjectId, excludePrId: Types.ObjectId, mergedBefore?: Date): Promise<PointsHistory> {
  const rows = await PullRequest.find({ userId, awardedAt: { $ne: null }, _id: { $ne: excludePrId }, ...(mergedBefore ? { mergedAt: { $lt: mergedBefore } } : {}) })
    .select('repoFullName repoOwner pointsAwarded scoring')
    .lean();
  return historyFrom(rows);
}
