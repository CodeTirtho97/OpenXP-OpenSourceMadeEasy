import type { Types } from 'mongoose';
import type { GitHubClient } from '../github/client.js';
import { authoredIssuesQuery, authoredPrsQuery } from '../github/queries.js';
import { PullRequest } from '../models/PullRequest.js';
import { User } from '../models/User.js';

const DAY = 24 * 3600 * 1000;
export const GSOC_THRESHOLD = 10;
export const GSOC_CACHE_HOURS = 24;

export type MeterColour = 'green' | 'amber' | 'red';
/** GSoC meter colour: green while few contributions, amber when close, red at the threshold. */
export const meterColour = (count: number): MeterColour => (count < 7 ? 'green' : count < GSOC_THRESHOLD ? 'amber' : 'red');

/**
 * GSoC beginner meter (plan §13.4): PRs + issues the user opened in repos they don't own.
 * Two cheap searches (only the total counts are read).
 */
export async function countOpenSourceContributions(gh: GitHubClient, login: string): Promise<number> {
  const [prs, issues] = [await gh.searchIssues(authoredPrsQuery(login)), await gh.searchIssues(authoredIssuesQuery(login))];
  return prs.total_count + issues.total_count;
}

/** The GSoC meter as the client shows it: count, threshold, colour and when it was counted. */
export function gsocView(cache: { count: number; fetchedAt: Date }, now = new Date()) {
  return {
    count: cache.count,
    threshold: GSOC_THRESHOLD,
    colour: meterColour(cache.count),
    fetchedAt: cache.fetchedAt,
    stale: now.getTime() - cache.fetchedAt.getTime() > GSOC_CACHE_HOURS * 3600 * 1000,
    note: 'GSoC counts people with fewer than ~10 open-source PRs/issues as beginners. Check the official FAQ before relying on this.',
  };
}

/** Caches a player's GSoC meter count on their profile. */
export async function saveGsoc(userId: Types.ObjectId, count: number, now = new Date()) {
  await User.updateOne({ _id: userId }, { $set: { gsocCache: { count, fetchedAt: now } } });
  return { count, fetchedAt: now };
}

/** Merged PRs per day for the last year, plus day and week streaks (plan §13.5). */
export async function progressStats(userId: Types.ObjectId, now = new Date()) {
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 364 * DAY);
  const prs = await PullRequest.find({ userId, mergedAt: { $gte: from } }).select('mergedAt pointsAwarded').lean();
  const days = new Map<string, { count: number; points: number }>();
  for (const p of prs) {
    const key = p.mergedAt!.toISOString().slice(0, 10);
    const d = days.get(key) ?? { count: 0, points: 0 };
    d.count++;
    d.points += p.pointsAwarded ?? 0;
    days.set(key, d);
  }
  const heatmap = Array.from({ length: 365 }, (_, i) => {
    const date = new Date(from.getTime() + i * DAY).toISOString().slice(0, 10);
    return { date, ...(days.get(date) ?? { count: 0, points: 0 }) };
  });

  // Day streak: consecutive days with a merge, ending today or yesterday
  let dayStreak = 0;
  for (let i = heatmap.length - 1; i >= 0; i--) {
    if (heatmap[i].count > 0) dayStreak++;
    else if (i === heatmap.length - 1) continue; // today can still happen
    else break;
  }
  // Week streak: consecutive ISO weeks (Mon–Sun, UTC) with a merge, ending this week or last week
  const weekIndex = (d: string) => Math.floor((new Date(d).getTime() / DAY + 3) / 7); // 1970-01-01 was a Thursday
  const weeks = new Set(heatmap.filter((h) => h.count > 0).map((h) => weekIndex(h.date)));
  const thisWeek = weekIndex(now.toISOString().slice(0, 10));
  let weekStreak = 0;
  for (let w = weeks.has(thisWeek) ? thisWeek : thisWeek - 1; weeks.has(w); w--) weekStreak++;

  return { heatmap, dayStreak, weekStreak, mergedThisYear: prs.length };
}
