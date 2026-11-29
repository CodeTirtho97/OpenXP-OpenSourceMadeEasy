import { isValidObjectId, type Types } from 'mongoose';
import { scoringConfig, type PlanName } from '../config/index.js';
import { allowedLevels } from '../feed/feedQuery.js';
import { ACTIVE_STATES, Claim, MANUAL_STATES, type ClaimState } from '../models/Claim.js';
import { Issue } from '../models/Issue.js';
import { PullRequest } from '../models/PullRequest.js';
import { limitsFor } from '../plans/plans.js';
import { lockForClaim } from '../scoring/locking.js';
import { repoMultiplier } from '../scoring/points.js';

export class ClaimError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

interface ClaimUser {
  _id: Types.ObjectId;
  level: number;
}

const isDuplicateKey = (err: unknown) => (err as { code?: number })?.code === 11000;

async function assertActiveRoom(user: ClaimUser, plan: PlanName, excludeClaimId?: Types.ObjectId) {
  const limit = limitsFor(plan).maxActiveClaims;
  if (limit === null) return;
  const active = await Claim.countDocuments({ userId: user._id, state: { $in: ACTIVE_STATES }, ...(excludeClaimId ? { _id: { $ne: excludeClaimId } } : {}) });
  if (active >= limit)
    throw new ClaimError(403, 'PLAN_LIMIT', `You can work on ${limit} issues at a time on your plan. Finish or remove one first.`, {
      feature: 'maxActiveClaims',
      limit,
      requiredPlan: 'pro',
    });
}

/** Can this user claim an issue at this level/tier? (Same rule as the feed: own level, lower levels, L2 EASY for Level 1.) */
export function isClaimableLevel(userLevel: number, level: number, tier: string): boolean {
  if (level <= userLevel) return true;
  const { nextEasy, nextEasyLocked } = allowedLevels(userLevel, false);
  return level === nextEasy && tier === 'EASY' && !nextEasyLocked;
}

/** Claim (or save) an issue: checks it is still available and within reach, then locks its points. */
export async function createClaim(user: ClaimUser, plan: PlanName, issueId: string, state: 'WATCHING' | 'COMMENTED') {
  if (!isValidObjectId(issueId)) throw new ClaimError(404, 'NOT_FOUND', 'Issue not found.');
  const issue = await Issue.findById(issueId).lean();
  if (!issue) throw new ClaimError(404, 'NOT_FOUND', 'Issue not found.');
  if (issue.state !== 'open') throw new ClaimError(409, 'ISSUE_CLOSED', 'This issue is closed.');
  if (issue.isAssigned) throw new ClaimError(409, 'ISSUE_ASSIGNED', 'Someone is already assigned to this issue.');
  if (!isClaimableLevel(user.level, issue.level, issue.tier))
    throw new ClaimError(403, 'LOCKED', `This is a Level ${issue.level} issue. Level up to unlock it.`, { level: issue.level });
  if (state !== 'WATCHING') await assertActiveRoom(user, plan);

  const now = new Date();
  try {
    return await Claim.create({
      userId: user._id,
      issueId: issue._id,
      state,
      locked: lockForClaim({ level: issue.level, tier: issue.tier, basePoints: issue.basePoints }, user.level),
      issueRef: { title: issue.title, url: issue.url, repoFullName: issue.repo?.fullName, number: issue.number, nodeId: issue.nodeId, stars: issue.repo?.stars },
      history: [{ state, at: now, by: 'claim' }],
    });
  } catch (err) {
    if (isDuplicateKey(err)) {
      const existing = await Claim.findOne({ userId: user._id, issueId: issue._id });
      throw new ClaimError(409, 'ALREADY_CLAIMED', 'You already track this issue.', { claimId: String(existing?._id), state: existing?.state });
    }
    throw err;
  }
}

/** Loads one of the user's own claims; anyone else's is reported as not found (doesn't leak existence). */
export async function findOwnClaim(userId: Types.ObjectId, claimId: string) {
  if (!isValidObjectId(claimId)) return null;
  return Claim.findOne({ _id: claimId, userId });
}

/**
 * Manual moves between WATCHING, COMMENTED and ASSIGNED (PR states come from PR sync and the GitHub check).
 * Moving to the state it's already in confirms that step by hand (e.g. "I asked on Discord"): it's recorded, not skipped.
 */
export async function moveClaim(user: ClaimUser, plan: PlanName, claimId: string, to: ClaimState) {
  const claim = await findOwnClaim(user._id, claimId);
  if (!claim) throw new ClaimError(404, 'NOT_FOUND', 'Claim not found.');
  if (!MANUAL_STATES.includes(to)) throw new ClaimError(400, 'INVALID_STATE', 'Only Watching, Commented and Assigned can be set by hand; PR states update automatically.');
  if (!MANUAL_STATES.includes(claim.state as ClaimState))
    throw new ClaimError(409, 'STATE_LOCKED', 'This claim has a pull request; its state updates automatically.');
  if (claim.state === to) {
    claim.history.push({ state: to, at: new Date(), by: 'you' });
    await claim.save();
    return claim;
  }
  if (ACTIVE_STATES.includes(to) && !ACTIVE_STATES.includes(claim.state as ClaimState)) await assertActiveRoom(user, plan, claim._id);
  claim.state = to;
  claim.history.push({ state: to, at: new Date(), by: 'you' });
  await claim.save();
  return claim;
}

/** The user's claims with the latest known issue data and the XP a merge would earn. */
export async function listClaims(user: ClaimUser, plan: PlanName) {
  const claims = await Claim.find({ userId: user._id }).sort({ updatedAt: -1 }).lean();
  const issues = await Issue.find({ _id: { $in: claims.map((c) => c.issueId) } })
    .select('state isAssigned linkedPrAttempts claimComments lastCheckedAt repo.stars repo.health repo.medianReplyHours')
    .lean();
  const byId = new Map(issues.map((i) => [String(i._id), i]));
  const prs = await PullRequest.find({ userId: user._id, claimId: { $in: claims.map((c) => c._id) } })
    .select('claimId url number title state reviewState pointsAwarded pointsBreakdown awardedAt mergedAt commitSha verified closesRefs')
    .lean();
  const prByClaim = new Map(prs.map((p) => [String(p.claimId), p]));
  const limit = limitsFor(plan).maxActiveClaims;
  return {
    claims: claims.map((c) => {
      const live = byId.get(String(c.issueId));
      const stars = live?.repo?.stars ?? c.issueRef.stars ?? 0;
      const multiplier = repoMultiplier(stars);
      const below = c.locked.level! < c.locked.userLevel!;
      return {
        id: String(c._id),
        issueId: String(c.issueId),
        state: c.state,
        locked: c.locked,
        issue: c.issueRef,
        expectedPoints: Math.round(c.locked.basePoints! * multiplier * (below ? scoringConfig.belowLevelFactor : 1)),
        multiplier,
        live: live
          ? {
              state: live.state,
              isAssigned: live.isAssigned,
              linkedPrAttempts: live.linkedPrAttempts,
              claimComments: live.claimComments,
              lastCheckedAt: live.lastCheckedAt ?? null,
              health: live.repo?.health ?? null,
              replyHours: live.repo?.medianReplyHours ?? null,
            }
          : null,
        history: c.history,
        evidence: c.evidence ?? null,
        pr: (() => {
          const p = prByClaim.get(String(c._id));
          return p
            ? {
                url: p.url,
                number: p.number,
                title: p.title,
                state: p.state,
                reviewState: p.reviewState ?? null,
                pointsAwarded: p.pointsAwarded,
                pointsBreakdown: p.pointsBreakdown ?? null,
                awarded: Boolean(p.awardedAt),
                verified: p.verified !== false,
                // Says "Fixes #N" (or similar), so the issue closes when it merges
                closesIssue: (p.closesRefs ?? []).some((r) => (r.repo ?? '').toLowerCase() === (c.issueRef.repoFullName ?? '').toLowerCase() && r.number === c.issueRef.number),
              }
            : null;
        })(),
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      };
    }),
    active: claims.filter((c) => ACTIVE_STATES.includes(c.state as ClaimState)).length,
    limit,
  };
}

/** Issue ids this user tracks (any state), with the claim's id and state: used to hide/mark them in the feed. */
export async function claimedIssueStates(userId: Types.ObjectId): Promise<Map<string, { id: string; state: string }>> {
  const claims = await Claim.find({ userId }).select('issueId state').lean();
  return new Map(claims.map((c) => [String(c.issueId), { id: String(c._id), state: c.state }]));
}
