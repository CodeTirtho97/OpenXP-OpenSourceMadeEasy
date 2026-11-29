import type { Types } from 'mongoose';
import { starterRepos as defaultStarterRepos, type Tier } from '../config/index.js';
import type { GitHubClient } from '../github/client.js';
import { authoredPrsQuery } from '../github/queries.js';
import { Claim, type ClaimState } from '../models/Claim.js';
import { Issue } from '../models/Issue.js';
import { PullRequest } from '../models/PullRequest.js';
import { Repo } from '../models/Repo.js';
import { User } from '../models/User.js';
import { awardPullRequest } from '../scoring/award.js';
import { lockForClaim, resolveLocked } from '../scoring/locking.js';
import { KeyedMutex } from '../util/keyedMutex.js';

const DAY = 24 * 3600 * 1000;
const SEARCH_PAGES = 3; // up to 300 PRs per sync (first sync = all time)
const PARALLEL = 4;
/** A PR is docs-only when every changed file is documentation (plan §10.3). */
const DOCS_FILE = /(\.md|\.mdx|\.rst|\.txt|\.adoc)$|^docs\//i;
// "Fixes #12", "closes owner/repo#12", "resolved #12"
const CLOSING_REF = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+(?:([\w.-]+\/[\w.-]+))?#(\d+)/gi;
const ISSUE_URL = /https?:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/(\d+)/gi;

export interface IssueRef {
  repo: string;
  number: number;
}

/** Issues a PR description says it closes (closing keywords or full issue URLs). Pure. */
export function referencedIssues(body: string | null | undefined, prRepo: string): IssueRef[] {
  const out = new Map<string, IssueRef>();
  const add = (repo: string, number: number) => out.set(`${repo.toLowerCase()}#${number}`, { repo, number });
  for (const m of (body ?? '').matchAll(CLOSING_REF)) add(m[1] ?? prRepo, Number(m[2]));
  for (const m of (body ?? '').matchAll(ISSUE_URL)) add(m[1], Number(m[2]));
  return [...out.values()];
}

/** True when every changed file in a PR is documentation. */
export function isDocsOnlyChange(files: { filename: string }[]): boolean {
  return files.length > 0 && files.every((f) => DOCS_FILE.test(f.filename));
}

/** The latest review per reviewer decides: any outstanding "changes requested" wins. Pure. */
export function reviewStateOf(reviews: { state: string; user?: { login?: string } | null; submitted_at?: string | null }[]): string | null {
  const latest = new Map<string, string>();
  for (const r of [...reviews].sort((a, b) => (a.submitted_at ?? '').localeCompare(b.submitted_at ?? ''))) {
    if (r.state === 'COMMENTED' || r.state === 'PENDING') continue; // comments don't change a decision
    latest.set(r.user?.login ?? '?', r.state);
  }
  const states = [...latest.values()];
  if (states.includes('CHANGES_REQUESTED')) return 'CHANGES_REQUESTED';
  if (states.includes('APPROVED')) return 'APPROVED';
  return null;
}

/** Turns a PR title into resume wording: drops "docs:"/"fix(parser):" prefixes and lowercases a normal first word (not acronyms). */
export function resumeChange(title: string): string {
  let change = title
    .trim()
    .replace(/\.$/, '')
    .replace(/^[a-z]+(\([^)]*\))?!?:\s*/i, '');
  if (/^[A-Z][a-z]+\b/.test(change)) change = change.charAt(0).toLowerCase() + change.slice(1);
  return change;
}

/** The starting resume line for a merged PR (the player can edit it). */
export function defaultResumeBullet(title: string, repo: string, stars: number, number: number): string {
  return `Contributed ${resumeChange(title)} to ${repo} (${stars.toLocaleString('en-US')}★); merged in PR #${number}.`;
}

const sameRepo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export interface SyncSummary {
  checked: number;
  merged: { repo: string; number: number; title: string; points: number; leveledUp: boolean }[];
  claimsUpdated: number;
  totalPoints: number;
  level: number;
}

export interface SyncUser {
  _id: Types.ObjectId;
  login: string;
  level: number;
  lastPrSyncAt?: Date | null;
}

const perUser = new KeyedMutex();

/**
 * Finds the user's PRs on GitHub, updates their claims, and awards XP for new merges (plan §13.2).
 * Sources: PRs updated since the last sync (all time on the first), plus every PR we know is still open.
 * One sync per user at a time; awarding is idempotent anyway.
 */
export function syncPullRequests(user: SyncUser, gh: GitHubClient, opts: { now?: Date; starters?: { fullName: string; practice: boolean }[] } = {}): Promise<SyncSummary> {
  return perUser.run(String(user._id), () => doSync(user, gh, opts));
}

async function doSync(user: SyncUser, gh: GitHubClient, opts: { now?: Date; starters?: { fullName: string; practice: boolean }[] }): Promise<SyncSummary> {
  const now = opts.now ?? new Date();
  const practiceRepos = (opts.starters ?? defaultStarterRepos).filter((s) => s.practice).map((s) => s.fullName.toLowerCase());
  const fresh = await User.findById(user._id).select('lastPrSyncAt level').lean();
  const lastSync = fresh?.lastPrSyncAt ?? user.lastPrSyncAt ?? null;

  // 1. Which PRs to look at
  const keys = new Map<string, IssueRef>();
  const since = lastSync ? new Date(lastSync.getTime() - DAY).toISOString().slice(0, 10) : undefined;
  for (let page = 1; page <= SEARCH_PAGES; page++) {
    const res = await gh.searchIssues(authoredPrsQuery(user.login, since), page, 'updated');
    for (const item of res.items as { number: number; repository_url: string; pull_request?: unknown }[]) {
      if (!item.pull_request) continue;
      const repo = item.repository_url.split('/repos/')[1];
      keys.set(`${repo.toLowerCase()}#${item.number}`, { repo, number: item.number });
    }
    if (res.items.length < 100) break;
  }
  const knownOpen = await PullRequest.find({ userId: user._id, state: 'OPEN', commitSha: null }).select('repoFullName number').lean();
  for (const p of knownOpen) keys.set(`${p.repoFullName.toLowerCase()}#${p.number}`, { repo: p.repoFullName, number: p.number });

  // 2. Fetch each PR, link it to a claim, update the claim
  const claims = await Claim.find({ userId: user._id });
  let claimsUpdated = 0;
  const list = [...keys.values()];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, list.length) }, async () => {
      while (next < list.length) {
        const { repo, number } = list[next++];
        const [owner, name] = repo.split('/');
        const pull = await gh.getPull(owner, name, number);
        if (pull.user?.login?.toLowerCase() !== user.login.toLowerCase()) continue; // only the user's own PRs
        const state = pull.merged_at ? 'MERGED' : pull.state === 'closed' ? 'CLOSED' : 'OPEN';
        const refs = referencedIssues(pull.body, pull.base.repo.full_name);
        // Linked by "Fixes #N" in the PR, or found by the GitHub check (the PR mentions the issue anywhere)
        const claim = claims.find(
          (c) =>
            refs.some((r) => sameRepo(r.repo, c.issueRef.repoFullName ?? '') && r.number === c.issueRef.number) ||
            (c.evidence?.pr && sameRepo(c.evidence.pr.repo, pull.base.repo.full_name) && c.evidence.pr.number === number),
        );
        const existing = await PullRequest.findOne({ userId: user._id, repoFullName: pull.base.repo.full_name, number }).select('awardedAt isDocsOnly resumeBullet').lean();

        const set: Record<string, unknown> = {
          url: pull.html_url,
          title: pull.title,
          state,
          mergedAt: pull.merged_at ? new Date(pull.merged_at) : null,
          // Merged by its own author? Then nobody else accepted the work (scores 0, still tracked)
          selfMerged: Boolean(pull.merged_at && pull.merged_by?.login && pull.merged_by.login.toLowerCase() === user.login.toLowerCase()),
          additions: pull.additions,
          deletions: pull.deletions,
          filesChanged: pull.changed_files,
          closesRefs: refs,
          starsAtMerge: pull.base.repo.stargazers_count,
          syncedAt: now,
          ...(claim ? { claimId: claim._id } : {}),
        };
        if (state === 'OPEN' && claim) set.reviewState = reviewStateOf(await gh.listPullReviews(owner, name, number));
        if (state === 'MERGED' && !existing?.awardedAt) {
          set.isDocsOnly = isDocsOnlyChange(await gh.listPullFiles(owner, name, number));
          if (!existing?.resumeBullet) set.resumeBullet = defaultResumeBullet(pull.title, pull.base.repo.full_name, pull.base.repo.stargazers_count, number);
        }
        await PullRequest.updateOne(
          { userId: user._id, repoFullName: pull.base.repo.full_name, number },
          { $set: set, $setOnInsert: { userId: user._id, repoFullName: pull.base.repo.full_name, number, repoOwner: owner.toLowerCase(), verified: true } },
          { upsert: true },
        );

        if (claim) {
          const to: ClaimState = state === 'MERGED' ? 'MERGED' : state === 'CLOSED' ? 'CLOSED' : set.reviewState === 'CHANGES_REQUESTED' ? 'CHANGES_REQUESTED' : 'PR_OPEN';
          if (claim.state !== to) {
            claim.state = to;
            claim.history.push({ state: to, at: now, by: 'sync' });
            await claim.save();
            claimsUpdated++;
          }
        }
      }
    }),
  );

  // 3. Award XP for new merges, oldest first (so "2nd PR in this repo" etc. follow real order)
  const merged: SyncSummary['merged'] = [];
  const toAward = await PullRequest.find({ userId: user._id, mergedAt: { $ne: null }, awardedAt: null }).sort({ mergedAt: 1 });
  for (const pr of toAward) {
    const current = await User.findById(user._id).select('level').lean(); // an earlier merge may have levelled the user up
    const result = await awardMerged(pr, { _id: user._id, level: current?.level ?? user.level }, practiceRepos);
    if (result?.awarded) merged.push({ repo: pr.repoFullName, number: pr.number, title: pr.title, points: result.points, leveledUp: result.leveledUp });
  }

  await User.updateOne({ _id: user._id }, { $set: { lastPrSyncAt: now } }); // only after a successful run
  const after = await User.findById(user._id).select('totalPoints level').lean();
  return { checked: keys.size, merged, claimsUpdated, totalPoints: after?.totalPoints ?? 0, level: after?.level ?? 1 };
}

/** Scores one merged PR: by its claim, else by the issue it closes (if we know it), else unclassified (plan §10.4). */
export async function awardMerged(pr: InstanceType<typeof PullRequest>, user: { _id: Types.ObjectId; level: number }, practiceRepos: string[], chosenTier?: Tier) {
  const claim = pr.claimId ? await Claim.findOne({ _id: pr.claimId, userId: user._id }).lean() : null;
  let issue = null;
  if (!claim) {
    for (const ref of pr.closesRefs ?? []) {
      // Indexed lookups (repo by its lowercase name, then issue by repoId + number) instead of a case-insensitive regex scan
      const repo = ref.repo ? await Repo.findOne({ fullNameLower: ref.repo.toLowerCase() }).select('_id').lean() : null;
      issue = repo ? await Issue.findOne({ repoId: repo._id, number: ref.number }).lean() : null;
      if (issue) break;
    }
  }
  const { locked, unclassified } = claim
    ? { locked: claim.locked as Parameters<typeof lockForClaim>[0] & { userLevel: number }, unclassified: false }
    : resolveLocked({ issue: issue ? { level: issue.level, tier: issue.tier, basePoints: issue.basePoints } : null, userLevel: user.level, chosenTier });

  const repoDoc = await Repo.findOne({ fullNameLower: pr.repoFullName.toLowerCase() }).select('stars isPractice').lean();
  const isPractice = practiceRepos.includes(pr.repoFullName.toLowerCase()) || Boolean(repoDoc?.isPractice);
  if (issue?.isDocsOnly && !pr.isDocsOnly) await PullRequest.updateOne({ _id: pr._id }, { $set: { isDocsOnly: true } });
  if (unclassified) await PullRequest.updateOne({ _id: pr._id }, { $set: { unclassified: true } });

  return awardPullRequest({
    prId: pr._id,
    locked: { level: locked.level!, tier: locked.tier as Tier, basePoints: locked.basePoints!, userLevel: locked.userLevel! },
    repo: { fullName: pr.repoFullName, owner: pr.repoFullName.split('/')[0], stars: pr.starsAtMerge ?? repoDoc?.stars ?? 0, isPractice },
  });
}
