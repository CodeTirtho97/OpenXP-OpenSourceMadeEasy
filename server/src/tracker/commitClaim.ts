import { isValidObjectId, type Types } from 'mongoose';
import { starterRepos } from '../config/index.js';
import type { GitHubClient } from '../github/client.js';
import { Claim } from '../models/Claim.js';
import { Issue } from '../models/Issue.js';
import { PullRequest } from '../models/PullRequest.js';
import { awardPullRequest } from '../scoring/award.js';
import { lockForClaim, resolveLocked } from '../scoring/locking.js';
import { defaultResumeBullet } from './prSync.js';

const COMMIT_URL = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/commit\/([0-9a-f]{7,40})\/?$/i;

export class CommitClaimError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Commit claims have no PR number; derive a stable, negative one from the SHA so it never clashes with real PRs. */
export const commitNumber = (sha: string) => -parseInt(sha.slice(0, 7), 16);

/**
 * For work merged by rebase or cherry-pick (no merged PR): the user points at the commit on the default
 * branch. We check the commit exists there and that they authored it, then score it as an unverified merge.
 */
export async function claimCommit(user: { _id: Types.ObjectId; login: string; level: number }, gh: GitHubClient, commitUrl: string, issueId?: string) {
  const m = COMMIT_URL.exec(commitUrl.trim());
  if (!m) throw new CommitClaimError(400, 'INVALID_URL', 'Paste a commit link like https://github.com/owner/repo/commit/abc1234');
  const [, owner, name, shaPart] = m;

  const commit = await gh.getCommit(owner, name, shaPart).catch((err: { status?: number }) => {
    if (err.status === 404 || err.status === 422) throw new CommitClaimError(404, 'COMMIT_NOT_FOUND', 'That commit does not exist.');
    throw err;
  });
  if (commit.author?.login?.toLowerCase() !== user.login.toLowerCase()) throw new CommitClaimError(403, 'NOT_YOUR_COMMIT', 'That commit was authored by someone else.');

  const repo = await gh.getRepo(owner, name);
  // In a repo you own or administer you can put commits on the default branch yourself, so nobody else
  // accepted the work. (GitHub reports your permissions with your own token, which also covers your orgs.)
  if (repo.owner?.login?.toLowerCase() === user.login.toLowerCase() || repo.permissions?.admin)
    throw new CommitClaimError(403, 'OWN_REPO', "Commits in a repo you own or administer don't earn XP. Open a pull request in someone else's project instead.");
  const compare = await gh.compareCommits(owner, name, repo.default_branch, commit.sha);
  if (compare.status !== 'behind' && compare.status !== 'identical')
    throw new CommitClaimError(409, 'NOT_ON_DEFAULT_BRANCH', `That commit is not on ${repo.default_branch} yet.`);

  const fullName = repo.full_name;
  const number = commitNumber(commit.sha);
  if (await PullRequest.exists({ userId: user._id, repoFullName: fullName, number })) throw new CommitClaimError(409, 'ALREADY_CLAIMED', 'You already claimed this commit.');

  let claim = null;
  let issue = null;
  if (issueId && isValidObjectId(issueId)) {
    claim = await Claim.findOne({ userId: user._id, issueId });
    issue = await Issue.findById(issueId).lean();
  }
  const title = commit.commit.message.split('\n')[0];
  const mergedAt = new Date(commit.commit.committer?.date ?? commit.commit.author?.date ?? Date.now());
  const pr = await PullRequest.create({
    userId: user._id,
    repoFullName: fullName,
    number,
    commitSha: commit.sha,
    url: commit.html_url,
    title,
    state: 'MERGED',
    mergedAt,
    verified: false,
    claimId: claim?._id,
    starsAtMerge: repo.stargazers_count,
    resumeBullet: defaultResumeBullet(title, fullName, repo.stargazers_count, 0).replace('merged in PR #0', `commit ${commit.sha.slice(0, 7)}`),
  });

  const { locked, unclassified } = claim
    ? { locked: claim.locked as { level: number; tier: 'EASY' | 'MEDIUM' | 'HARD'; basePoints: number; userLevel: number }, unclassified: false }
    : resolveLocked({ issue: issue ? lockForClaim({ level: issue.level, tier: issue.tier, basePoints: issue.basePoints }, user.level) : null, userLevel: user.level });
  if (unclassified) await PullRequest.updateOne({ _id: pr._id }, { $set: { unclassified: true } });
  if (claim) {
    claim.state = 'MERGED';
    claim.history.push({ state: 'MERGED', at: new Date() });
    await claim.save();
  }
  const isPractice = starterRepos.some((s) => s.practice && s.fullName.toLowerCase() === fullName.toLowerCase());
  const award = await awardPullRequest({ prId: pr._id, locked, repo: { fullName, owner, stars: repo.stargazers_count, isPractice } });
  return { prId: String(pr._id), award };
}
