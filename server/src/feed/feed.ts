import { Types } from 'mongoose';
import { cacheConfig as defaultCacheConfig, type CacheConfig, type PlanName } from '../config/index.js';
import { FetchCache } from '../models/FetchCache.js';
import { claimedIssueStates } from '../tracker/claims.js';
import { Issue } from '../models/Issue.js';
import { limitsFor } from '../plans/plans.js';
import { minPointsFor } from '../scoring/levels.js';
import { competitionScore, effectivePoints, fitScore } from '../suggest/fit.js';
import { allowedLevels, buildBaseFilter, buildFeedFilter, hasViewFilters, type FeedParams, type SortKey } from './feedQuery.js';

/** At most this many matches are scored and sorted in memory per request (plan §11.1). */
export const FEED_CANDIDATE_CAP = 500;
const FACET_SCAN_CAP = 2000;

// Everything the card needs; the issue body stays on the server
export const FEED_PROJECTION =
  'repoId number title url state labels level tier basePoints difficultySource isDocsOnly commentsCount claimComments linkedPrAttempts isAssigned createdAtGh lastCheckedAt reactionsCount authorAssociation milestone repo';

export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- lean Mongo rows

export type WidenSuggestion = 'minStars' | 'languages' | 'showEasier' | 'showLowHealth' | 'clearFilters';

/** Compares two optional numbers: ascending (1) or descending (-1), with missing values always last. */
function byNumber(a: number | null | undefined, b: number | null | undefined, dir: 1 | -1): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return dir * (a - b);
}
const time = (d: Date | string | null | undefined) => (d ? new Date(d).getTime() : 0);

const SORTERS: Record<SortKey, (a: Row, b: Row) => number> = {
  recommended: (a, b) => b.fit - a.fit,
  points: (a, b) => b.effectivePoints - a.effectivePoints,
  newest: (a, b) => time(b.createdAtGh) - time(a.createdAtGh),
  active: (a, b) => time(b.repo?.pushedAt) - time(a.repo?.pushedAt),
  reply: (a, b) => byNumber(a.repo?.medianReplyHours, b.repo?.medianReplyHours, 1),
  mergeRate: (a, b) => byNumber(a.repo?.mergeRate, b.repo?.mergeRate, -1),
  competition: (a, b) => a.competition - b.competition,
  stars: (a, b) => (b.repo?.stars ?? 0) - (a.repo?.stars ?? 0),
};

function countValues(rows: Row[], get: (r: Row) => (string | null | undefined)[]): { value: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of rows) for (const v of new Set(get(r))) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 30)
    .map(([value, count]) => ({ value, count }));
}

export interface FeedUser {
  _id: Types.ObjectId;
  level: number;
  preferredLangs: string[];
}

export async function getFeed(
  p: FeedParams,
  user: FeedUser,
  plan: PlanName,
  opts: { cfg?: CacheConfig; now?: Date; excludeIssueIds?: Types.ObjectId[] } = {},
) {
  const cfg = opts.cfg ?? defaultCacheConfig;
  const now = opts.now ?? new Date();
  const userLevel = user.level;
  const cache = await FetchCache.findOne({ searchKey: p.searchKey }).select('repoIds filters').lean();
  const repoIds = cache?.repoIds ?? [];
  const empty = { issues: [], total: 0, page: p.page, size: p.size, userLevel, truncated: false, widenSuggestions: [] as WidenSuggestion[], facets: { labels: [], licenses: [], tech: [], languages: [] } };
  if (repoIds.length === 0) return empty;

  // Issues the user already tracks are hidden by default (plan §11.1), or shown with their claim state
  const claimed = await claimedIssueStates(user._id);
  const claimedIds = [...claimed.keys()].map((id) => new Types.ObjectId(id));
  const excludeIssueIds = [...(opts.excludeIssueIds ?? []), ...(p.showClaimed ? [] : claimedIds)];
  const filter = buildFeedFilter(p, { userLevel, repoIds, now, excludeIssueIds });
  const [candidates, facetRows] = await Promise.all([
    Issue.find(filter).sort({ createdAtGh: -1 }).limit(FEED_CANDIDATE_CAP).select(FEED_PROJECTION).lean<Row[]>(),
    Issue.find(buildBaseFilter({ userLevel, repoIds, showEasier: p.showEasier }))
      .limit(FACET_SCAN_CAP)
      .select('labels repo.license repo.detectedTech repo.primaryLanguage')
      .lean<Row[]>(),
  ]);

  const scored = candidates
    .map((r) => decorateRow(r, userLevel, user.preferredLangs, p.showEasier))
    .filter((r) => p.minPoints === undefined || r.effectivePoints >= p.minPoints);

  const sorter = SORTERS[p.sort];
  scored.sort((a, b) => sorter(a, b) || time(b.createdAtGh) - time(a.createdAtGh));

  const total = scored.length;
  const pageRows = scored.slice((p.page - 1) * p.size, p.page * p.size);

  const widenSuggestions: WidenSuggestion[] = [];
  if (total < cfg.minResultsBeforeWidening) {
    if (hasViewFilters(p)) widenSuggestions.push('clearFilters');
    if (!p.showEasier && userLevel > 1) widenSuggestions.push('showEasier');
    if (!p.showLowHealth) widenSuggestions.push('showLowHealth');
    if ((cache?.filters?.minStars ?? 0) > 10) widenSuggestions.push('minStars');
    const maxLangs = limitsFor(plan).maxLanguagesPerSearch;
    if (maxLangs === null || (cache?.filters?.languages?.length ?? 0) < maxLangs) widenSuggestions.push('languages');
  }

  return {
    issues: pageRows.map((r) => ({ ...toFeedIssue(r), claimState: claimed.get(String(r._id)) ?? null })),
    total,
    page: p.page,
    size: p.size,
    userLevel,
    truncated: candidates.length === FEED_CANDIDATE_CAP,
    widenSuggestions,
    facets: {
      labels: countValues(facetRows, (r) => r.labels ?? []),
      licenses: countValues(facetRows, (r) => [r.repo?.license]),
      tech: countValues(facetRows, (r) => r.repo?.detectedTech ?? []),
      languages: countValues(facetRows, (r) => [r.repo?.primaryLanguage]),
    },
  };
}

/** Adds effective points, fit score, reasons and lock state to a lean issue row (shared with suggestions). */
export function decorateRow(r: Row, userLevel: number, prefs: string[], showEasier = false): Row {
  const { nextEasy, nextEasyLocked } = allowedLevels(userLevel, showEasier);
  const pts = effectivePoints(r as never, userLevel);
  const fit = fitScore(r as never, { userLevel, prefs });
  const locked = nextEasyLocked && r.level === nextEasy;
  return {
    ...r,
    effectivePoints: pts.points,
    multiplier: pts.multiplier,
    belowLevel: pts.belowLevel,
    fit: fit.fit,
    whyChips: fit.whyChips,
    competition: competitionScore(r as never),
    locked,
    unlocksAt: locked ? minPointsFor(r.level) : null,
  };
}

/** The feed's card shape (plan §11.6). */
export function toFeedIssue(r: Row) {
  const repo = r.repo ?? {};
  return {
    id: String(r._id),
    repoId: r.repoId ? String(r.repoId) : null,
    number: r.number,
    title: r.title,
    url: r.url,
    labels: r.labels ?? [],
    level: r.level,
    tier: r.tier,
    basePoints: r.basePoints,
    effectivePoints: r.effectivePoints,
    multiplier: r.multiplier,
    belowLevel: r.belowLevel,
    difficultySource: r.difficultySource,
    isDocsOnly: r.isDocsOnly,
    locked: r.locked,
    unlocksAt: r.unlocksAt,
    fit: r.fit,
    whyChips: r.whyChips,
    commentsCount: r.commentsCount,
    claimComments: r.claimComments,
    linkedPrAttempts: r.linkedPrAttempts,
    isAssigned: r.isAssigned,
    reactionsCount: r.reactionsCount ?? 0,
    authorAssociation: r.authorAssociation ?? null,
    milestone: r.milestone ?? null,
    createdAtGh: r.createdAtGh,
    lastCheckedAt: r.lastCheckedAt,
    repo: {
      fullName: repo.fullName,
      url: repo.fullName ? `https://github.com/${repo.fullName}` : null,
      stars: repo.stars ?? 0,
      forks: repo.forks ?? 0,
      license: repo.license ?? null,
      primaryLanguage: repo.primaryLanguage ?? null,
      topLanguages: repo.topLanguages ?? [],
      detectedTech: repo.detectedTech ?? [],
      pushedAt: repo.pushedAt ?? null,
      health: repo.health ?? null,
      mergeRate: repo.mergeRate ?? null,
      medianReplyHours: repo.medianReplyHours ?? null,
      hasContributing: repo.hasContributing ?? false,
      hasCoc: repo.hasCoc ?? false,
      hasCi: repo.hasCi ?? false,
      aiPolicy: repo.aiPolicy ?? 'UNKNOWN',
      isPractice: repo.isPractice ?? false,
      contributingUrl: repo.contributingUrl ?? null,
    },
  };
}

export type FeedResponse = Awaited<ReturnType<typeof getFeed>>;
