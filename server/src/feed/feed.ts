import { Types } from 'mongoose';
import { cacheConfig as defaultCacheConfig, type CacheConfig, type PlanName } from '../config/index.js';
import { FetchCache } from '../models/FetchCache.js';
import { claimedIssueStates } from '../tracker/claims.js';
import { Issue } from '../models/Issue.js';
import { Repo } from '../models/Repo.js';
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
const time = (d: Date | string | null | undefined) => (d ? new Date(d).getTime() : null);

/** What each sort compares. */
const SORT_BY: Record<SortKey, { value: (r: Row) => number | null | undefined }> = {
  recommended: { value: (r) => r.fit },
  points: { value: (r) => r.effectivePoints },
  newest: { value: (r) => time(r.createdAtGh) },
  active: { value: (r) => time(r.repo?.pushedAt) },
  reply: { value: (r) => r.repo?.medianReplyHours },
  mergeRate: { value: (r) => r.repo?.mergeRate },
  competition: { value: (r) => r.competition },
  stars: { value: (r) => r.repo?.stars ?? 0 },
};

/**
 * Sorts by the chosen value in the chosen direction: ascending unless told otherwise, except "recommended", which is
 * always best match first. Unknown values always go last.
 */
export function sorterFor(sort: SortKey, dir?: 'asc' | 'desc') {
  const { value } = SORT_BY[sort];
  const sign = (sort === 'recommended' ? 'desc' : (dir ?? 'asc')) === 'asc' ? 1 : -1;
  return (a: Row, b: Row): number => {
    const x = value(a);
    const y = value(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return sign * (x - y);
  };
}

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
  preferredTech?: string[];
  preferredWork?: string[];
}

/** A player's preferences, ready for decorateRow */
export const prefsOf = (u: { preferredLangs: string[]; preferredTech?: string[]; preferredWork?: string[] }): Prefs => ({ langs: u.preferredLangs, tech: u.preferredTech, work: u.preferredWork });

/** The Explore feed for one player: the search's issues, filtered, scored, sorted and paged, plus filter facets. */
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
    .map((r) => decorateRow(r, userLevel, prefsOf(user), p.showEasier))
    .filter((r) => p.minPoints === undefined || r.effectivePoints >= p.minPoints);

  const sorter = sorterFor(p.sort, p.dir);
  const newestFirst = sorterFor('newest', 'desc');
  scored.sort((a, b) => sorter(a, b) || newestFirst(a, b));

  const total = scored.length;
  const pageRows = scored.slice((p.page - 1) * p.size, p.page * p.size);
  // The repo facts the card's Details show, for the repos on this page
  const pageRepoIds = [...new Set(pageRows.map((r) => String(r.repoId)).filter(Boolean))];
  const about = new Map(
    (await Repo.find({ _id: { $in: pageRepoIds } }).select('description contributorsCount openIssuesCount topics homepage createdAtGh').lean<Row[]>()).map((r) => [
      String(r._id),
      {
        description: r.description ?? null,
        contributorsCount: r.contributorsCount ?? null,
        openIssuesCount: r.openIssuesCount ?? null,
        topics: r.topics ?? [],
        homepage: r.homepage || null,
        createdAtGh: r.createdAtGh ?? null,
      },
    ]),
  );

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
    issues: pageRows.map((r) => {
      const issue = toFeedIssue(r);
      return {
        ...issue,
        repo: { ...issue.repo, about: about.get(String(r.repoId)) ?? null },
        claimState: claimed.get(String(r._id)) ?? null,
      };
    }),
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
/** What the player prefers: languages, plus optional frameworks/tools and kinds of work (Settings → Your stack). */
export type Prefs = { langs: string[]; tech?: string[]; work?: string[] };

/** Adds the per-player fields to an issue row: points at their level, fit, competition and whether it is locked. */
export function decorateRow(r: Row, userLevel: number, prefs: Prefs, showEasier = false): Row {
  const { nextEasy, nextEasyLocked } = allowedLevels(userLevel, showEasier);
  const pts = effectivePoints(r as never, userLevel);
  const fit = fitScore(r as never, { userLevel, prefs: prefs.langs, tech: prefs.tech, work: prefs.work });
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
