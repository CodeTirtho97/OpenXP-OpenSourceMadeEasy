import { Types } from 'mongoose';
import { PullRequest } from '../models/PullRequest.js';
import { User } from '../models/User.js';
import { KeyedMutex } from '../util/keyedMutex.js';
import { loadHistory } from './history.js';
import { levelFor } from './levels.js';
import { calculatePoints, type LockedPoints, type PointsBreakdown } from './points.js';
import { resolveLocked } from './locking.js';
import type { Tier } from '../config/index.js';

export interface AwardInput {
  prId: Types.ObjectId | string;
  locked: LockedPoints;
  repo: { fullName: string; owner: string; stars: number; isPractice: boolean };
}

export type AwardResult =
  | { awarded: true; points: number; breakdown: PointsBreakdown; totalPoints: number; newLevel: number; leveledUp: boolean }
  | { awarded: false; reason: 'NOT_FOUND' | 'NOT_MERGED' | 'ALREADY_AWARDED' };

// One award at a time per user, so the history each PR is scored against is consistent.
const perUser = new KeyedMutex();

/**
 * Totals are *derived* from the user's awarded PRs rather than incremented, so they can never drift
 * (a crash between two writes, or a re-run, heals itself on the next award).
 */
export async function recomputeTotals(userId: Types.ObjectId): Promise<{ totalPoints: number; level: number }> {
  const [row] = await PullRequest.aggregate<{ total: number }>([
    { $match: { userId, awardedAt: { $ne: null } } },
    { $group: { _id: null, total: { $sum: '$pointsAwarded' } } },
  ]);
  const totalPoints = row?.total ?? 0;
  const level = levelFor(totalPoints);
  await User.updateOne({ _id: userId }, { $set: { totalPoints, level } });
  return { totalPoints, level };
}

/**
 * Scores a merged PR exactly once (plan §10.5): a conditional write (`awardedAt` still empty) makes it
 * idempotent even if two syncs race, and a PR that legitimately scores 0 is still marked as awarded.
 */
export async function awardPullRequest(input: AwardInput): Promise<AwardResult> {
  const pr = await PullRequest.findById(input.prId);
  if (!pr) return { awarded: false, reason: 'NOT_FOUND' };

  return perUser.run(String(pr.userId), async () => {
    const fresh = await PullRequest.findById(pr._id);
    if (!fresh) return { awarded: false, reason: 'NOT_FOUND' } as const;
    if (!fresh.mergedAt) return { awarded: false, reason: 'NOT_MERGED' } as const;
    if (fresh.awardedAt) return { awarded: false, reason: 'ALREADY_AWARDED' } as const;

    const history = await loadHistory(fresh.userId, fresh._id);
    const result = calculatePoints({
      pr: { mergedAt: fresh.mergedAt, isDocsOnly: fresh.isDocsOnly, selfMerged: fresh.selfMerged },
      locked: input.locked,
      repo: input.repo,
      history,
    });

    const written = await PullRequest.findOneAndUpdate(
      { _id: fresh._id, awardedAt: null },
      {
        $set: {
          pointsAwarded: result.points,
          pointsBreakdown: result.breakdown,
          awardedAt: new Date(),
          scoring: { level: input.locked.level, tier: input.locked.tier, userLevel: input.locked.userLevel, isPractice: input.repo.isPractice },
        },
      },
      { returnDocument: 'after' },
    );
    if (!written) return { awarded: false, reason: 'ALREADY_AWARDED' } as const;

    const before = await User.findById(fresh.userId).select('level');
    const totals = await recomputeTotals(fresh.userId);
    return {
      awarded: true,
      points: result.points,
      breakdown: result.breakdown,
      totalPoints: totals.totalPoints,
      newLevel: totals.level,
      leveledUp: totals.level > (before?.level ?? 1),
    } as const;
  });
}

/**
 * The user picks the tier of an unclassified PR (plan §10.4): allowed once, then locked. Re-scores the PR
 * against the PRs merged before it and recomputes the user's totals.
 */
export async function rescoreWithTier(
  prId: Types.ObjectId | string,
  userId: Types.ObjectId,
  tier: Tier,
  repo: { fullName: string; owner: string; stars: number; isPractice: boolean },
): Promise<{ ok: true; points: number; breakdown: PointsBreakdown } | { ok: false; reason: 'NOT_FOUND' | 'NOT_UNCLASSIFIED' | 'ALREADY_CHOSEN' }> {
  return perUser.run(String(userId), async () => {
    const pr = await PullRequest.findOne({ _id: prId, userId });
    if (!pr) return { ok: false, reason: 'NOT_FOUND' } as const;
    if (!pr.unclassified || !pr.awardedAt) return { ok: false, reason: 'NOT_UNCLASSIFIED' } as const;
    if (pr.tierChosen) return { ok: false, reason: 'ALREADY_CHOSEN' } as const;
    const userLevel = pr.scoring?.userLevel ?? 1;
    const { locked } = resolveLocked({ userLevel, chosenTier: tier });
    const history = await loadHistory(userId, pr._id, pr.mergedAt ?? undefined);
    const result = calculatePoints({ pr: { mergedAt: pr.mergedAt, isDocsOnly: pr.isDocsOnly, selfMerged: pr.selfMerged }, locked, repo, history });
    pr.pointsAwarded = result.points;
    pr.pointsBreakdown = result.breakdown;
    pr.scoring = { level: locked.level, tier: locked.tier, userLevel, isPractice: repo.isPractice };
    pr.tierChosen = true;
    await pr.save();
    await recomputeTotals(userId);
    return { ok: true, points: result.points, breakdown: result.breakdown } as const;
  });
}
