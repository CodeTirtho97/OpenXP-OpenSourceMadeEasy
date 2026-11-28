import type { Types } from 'mongoose';
import { classifierConfig, starterRepos as defaultStarterRepos, type Tier } from '../config/index.js';
import { decorateRow, FEED_PROJECTION, prefsOf, toFeedIssue, type Row } from '../feed/feed.js';
import { Issue } from '../models/Issue.js';
import { PullRequest } from '../models/PullRequest.js';
import { Repo } from '../models/Repo.js';
import { Claim } from '../models/Claim.js';
import { minPointsFor } from '../scoring/levels.js';

const CANDIDATE_CAP = 1000;
const NEXT_TIER: Record<Tier, Tier | null> = { EASY: 'MEDIUM', MEDIUM: 'HARD', HARD: null };
const DAY = 24 * 3600 * 1000;

export interface SuggestionUser {
  _id: Types.ObjectId;
  level: number;
  totalPoints: number;
  weeklyGoal: number;
  preferredLangs: string[];
  preferredTech?: string[];
  preferredWork?: string[];
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Issues a user can claim right now: their level (plus Level 2 EASY for Level-1 users), open,
 * unassigned, no PR, not in a low-health repo. Locked next-level issues are never suggested.
 */
export function claimableFilter(userLevel: number, excludeIssueIds: Types.ObjectId[] = []) {
  const levels: Record<string, unknown>[] = [{ level: userLevel }];
  if (userLevel === 1) levels.push({ level: 2, tier: 'EASY' });
  return {
    state: 'open' as const,
    ...(excludeIssueIds.length ? { _id: { $nin: excludeIssueIds } } : {}),
    isAssigned: false,
    linkedPrAttempts: 0,
    $and: [{ $or: levels }, { $or: [{ 'repo.health': { $gte: classifierConfig.health.hideBelow } }, { 'repo.health': null }] }],
  };
}

/** Monday 00:00 UTC of the current week. */
export function weekStart(now: Date): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const daysSinceMonday = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - daysSinceMonday * DAY);
}

async function scored(filter: Record<string, unknown>, user: SuggestionUser): Promise<Row[]> {
  const rows = await Issue.find(filter).sort({ createdAtGh: -1 }).limit(CANDIDATE_CAP).select(FEED_PROJECTION).lean<Row[]>();
  return rows.map((r) => decorateRow(r, user.level, prefsOf(user))).sort((a, b) => b.fit - a.fit);
}

/** Best `n` by fit, at most one per repo (so the picks are varied). */
function pickDistinct(rows: Row[], n: number, taken = new Set<string>()): Row[] {
  const out: Row[] = [];
  for (const r of rows) {
    const repo = r.repo?.fullName ?? '';
    if (taken.has(repo)) continue;
    taken.add(repo);
    out.push(r);
    if (out.length === n) break;
  }
  return out;
}

/** Top 3 for this user across every cached search (plan §11.5). Prefers their languages. */
async function top3(user: SuggestionUser, claimed: Types.ObjectId[]) {
  const base = claimableFilter(user.level, claimed);
  const prefs = user.preferredLangs;
  let picks: Row[] = [];
  const taken = new Set<string>();
  if (prefs.length) {
    const byLang = await scored({ ...base, $or: [{ 'repo.primaryLanguage': { $in: prefs } }, { 'repo.topLanguages': { $in: prefs } }] }, user);
    picks = pickDistinct(byLang, 3, taken);
  }
  if (picks.length < 3) {
    const seen = new Set(picks.map((p) => String(p._id)));
    const all = (await scored(base, user)).filter((r) => !seen.has(String(r._id)));
    picks = [...picks, ...pickDistinct(all, 3 - picks.length, taken)];
  }
  return picks.map(toFeedIssue);
}

/** After a merge: the best claimable issue in the same repo, at the same or the next tier. */
async function nextUp(user: SuggestionUser, claimed: Types.ObjectId[]) {
  const last = await PullRequest.findOne({ userId: user._id, mergedAt: { $ne: null } }).sort({ mergedAt: -1 }).lean();
  if (!last) return null;
  const tier = (last.scoring?.tier as Tier | undefined) ?? 'EASY';
  const tiers = [tier, NEXT_TIER[tier]].filter((t): t is Tier => t !== null);
  const rows = await scored(
    { ...claimableFilter(user.level, claimed), 'repo.fullName': { $regex: `^${escapeRegex(last.repoFullName)}$`, $options: 'i' }, tier: { $in: tiers } },
    user,
  );
  return {
    basedOn: { repoFullName: last.repoFullName, prNumber: last.number, prUrl: last.url, mergedAt: last.mergedAt },
    issue: rows[0] ? toFeedIssue(rows[0]) : null,
  };
}

/** For beginners (under 100 XP): a short checklist, the starter repos, and a few easy issues in them. */
async function starterPath(user: SuggestionUser, claimed: Types.ObjectId[], starters = defaultStarterRepos) {
  const threshold = minPointsFor(2);
  if (user.totalPoints >= threshold) return null;

  const practice = starters.filter((s) => s.practice).map((s) => s.fullName.toLowerCase());
  const merged = await PullRequest.find({ userId: user._id, mergedAt: { $ne: null } }).select('repoFullName').lean();
  const practiceDone = merged.some((p) => practice.includes(p.repoFullName.toLowerCase()));
  const realDone = merged.some((p) => !practice.includes(p.repoFullName.toLowerCase()));

  const known = await Repo.find({ fullNameLower: { $in: starters.map((s) => s.fullName.toLowerCase()) } })
    .select('fullName fullNameLower description stars openIssuesCount primaryLanguage')
    .lean();
  const byName = new Map(known.map((r) => [r.fullNameLower, r]));
  const repos = starters.map((s) => {
    const r = byName.get(s.fullName.toLowerCase());
    return {
      fullName: s.fullName,
      url: `https://github.com/${s.fullName}`,
      practice: s.practice,
      note: s.note ?? null,
      description: r?.description ?? null,
      stars: r?.stars ?? null,
      primaryLanguage: r?.primaryLanguage ?? null,
    };
  });

  const starterIssues = (
    await scored(
      { ...claimableFilter(user.level, claimed), 'repo.fullName': { $in: starters.map((s) => new RegExp(`^${escapeRegex(s.fullName)}$`, 'i')) } },
      user,
    )
  )
    .slice(0, 3)
    .map(toFeedIssue);

  return {
    pointsToGo: threshold - user.totalPoints,
    steps: [
      { id: 'practice', title: 'Make your first practice pull request', done: practiceDone, url: 'https://github.com/firstcontributions/first-contributions' },
      { id: 'first-real', title: 'Get a pull request merged in a real project', done: realDone, url: null },
      { id: 'level-2', title: `Reach Level 2 (${threshold} XP)`, done: user.level >= 2, url: null },
    ],
    repos,
    starterIssues,
  };
}

async function weekly(user: SuggestionUser, now: Date) {
  const start = weekStart(now);
  const mergedThisWeek = await PullRequest.countDocuments({ userId: user._id, mergedAt: { $gte: start } });
  return { goal: user.weeklyGoal, mergedThisWeek, weekStartsAt: start };
}

/** Everything the dashboard suggests (plan §11.5). Computed on request; no background job. */
export async function getSuggestions(user: SuggestionUser, now: Date = new Date()) {
  // Never suggest something the user already claimed or saved
  const claimed = (await Claim.find({ userId: user._id }).select('issueId').lean()).map((c) => c.issueId);
  const [t, n, s, w] = await Promise.all([top3(user, claimed), nextUp(user, claimed), starterPath(user, claimed), weekly(user, now)]);
  return { top3: t, nextUp: n, starterPath: s, weekly: w };
}

export type Suggestions = Awaited<ReturnType<typeof getSuggestions>>;
