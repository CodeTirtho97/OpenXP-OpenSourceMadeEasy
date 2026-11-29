import type { Types } from 'mongoose';
import { z } from 'zod';
import { classifierConfig, levelsConfig } from '../config/index.js';
import { WORK, WORK_FILTERS, WORK_MATCH, type WorkFilter } from '../suggest/interests.js';

export const SORTS = ['recommended', 'points', 'newest', 'active', 'reply', 'mergeRate', 'competition', 'stars'] as const;
export type SortKey = (typeof SORTS)[number];

const list = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : [v]).flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean)));
const bool = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === true || v === 'true' || v === '1'));
const num = (min: number, max: number) => z.coerce.number().min(min).max(max).optional();

/** Every view filter. Changing these never calls GitHub. */
export const feedParamsSchema = z.object({
  searchKey: z.string().min(1),
  sort: z.enum(SORTS).default('recommended'),
  /** Sort direction; ascending when left out ("recommended" is always best match first) */
  dir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  size: z.coerce.number().int().min(1).max(50).default(20),
  levels: list.pipe(z.array(z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(levelsConfig.levels.length)))),
  tiers: list.pipe(z.array(z.enum(['EASY', 'MEDIUM', 'HARD']))),
  minPoints: num(0, 100_000),
  labels: list,
  minStars: num(0, 10_000_000),
  maxStars: num(0, 10_000_000),
  licenses: list,
  pushedWithinDays: num(1, 3650),
  maxReplyHours: num(0, 100_000),
  minMergeRate: num(0, 1),
  unassignedNoPr: bool.transform((v) => v ?? true),
  maxIssueAgeDays: num(1, 3650),
  maxComments: num(0, 10_000),
  hasContributing: bool,
  aiPolicy: list.pipe(z.array(z.enum(['NONE', 'MENTIONED', 'UNKNOWN']))),
  tech: list,
  /** Kinds of work (docs | bugs | features | tests | cleanup), matched by label the same way the ranking does. */
  work: list.pipe(z.array(z.enum(WORK_FILTERS))),
  /** Repo primary language (a view filter, unlike the search's languages). */
  languages: list,
  showEasier: bool.transform((v) => v ?? false),
  /** Hide repos whose health is under this (0 shows every repo). Defaults to the classifier's hideBelow. */
  minHealth: z.coerce.number().int().min(0).max(100).optional(),
  /** Older links: true means the same as minHealth=0. */
  showLowHealth: bool.transform((v) => v ?? false),
  /** Include issues the user already claimed or saved (marked with their claim state). */
  showClaimed: bool.transform((v) => v ?? false),
});
export type FeedParams = z.infer<typeof feedParamsSchema>;

const DAY = 24 * 3600 * 1000;

/**
 * Issues of any of these kinds. Issues classified before kinds were stored (no `work` field yet) fall back to their
 * labels, as before; they get `work` on their next scan.
 */
export function workClause(kinds: WorkFilter[]) {
  const kindLabels = WORK.flatMap((w) => WORK_MATCH[w].labels);
  const legacy = kinds.flatMap((w): Record<string, unknown>[] =>
    w === 'other'
      ? [{ labels: { $nin: kindLabels }, isDocsOnly: { $ne: true } }]
      : [...(WORK_MATCH[w].labels.length ? [{ labels: { $in: WORK_MATCH[w].labels } }] : []), ...(WORK_MATCH[w].docsOnly ? [{ isDocsOnly: true }] : [])],
  );
  return { $or: [{ work: { $in: kinds } }, ...(legacy.length ? [{ work: { $exists: false }, $or: legacy }] : [])] };
}

/** The lowest repo health the feed shows: minHealth, else 0 for showLowHealth, else the default floor. */
export const healthFloor = (p: { minHealth?: number; showLowHealth?: boolean }) => p.minHealth ?? (p.showLowHealth ? 0 : classifierConfig.health.hideBelow);

/** Repos at or above the floor, plus repos whose health isn't known yet. */
export const healthClause = (floor: number) => ({ $or: [{ 'repo.health': { $gte: floor } }, { 'repo.health': null }] });

/** Which levels a user may see. */
export function allowedLevels(userLevel: number, showEasier: boolean, maxLevel = levelsConfig.levels.length) {
  const own = [userLevel];
  const easier = showEasier ? Array.from({ length: userLevel - 1 }, (_, i) => i + 1) : [];
  // Level 1 is small, so Level-1 users also get Level 2 EASY *unlocked*; everyone else sees it locked.
  const nextEasy = userLevel < maxLevel ? userLevel + 1 : null;
  return { own, easier, nextEasy, nextEasyLocked: userLevel !== 1 };
}

/** Builds the single MongoDB filter for the feed (pure; minPoints is applied later in JS). */
export function buildFeedFilter(p: FeedParams, ctx: { userLevel: number; repoIds: Types.ObjectId[]; now: Date; excludeIssueIds?: Types.ObjectId[] }) {
  const { own, easier, nextEasy } = allowedLevels(ctx.userLevel, p.showEasier);
  const pick = (levels: number[]) => (p.levels.length ? levels.filter((l) => p.levels.includes(l)) : levels);
  const sameOrEasier = pick([...own, ...easier]);
  const next = nextEasy !== null && pick([nextEasy]).length ? nextEasy : null;

  const levelClauses: Record<string, unknown>[] = [];
  if (sameOrEasier.length) levelClauses.push({ level: { $in: sameOrEasier } });
  if (next !== null && (p.tiers.length === 0 || p.tiers.includes('EASY'))) levelClauses.push({ level: next, tier: 'EASY' });

  const and: Record<string, unknown>[] = [
    { repoId: { $in: ctx.repoIds } },
    { state: 'open' },
    levelClauses.length ? { $or: levelClauses } : { _id: { $exists: false } }, // nothing allowed → match nothing
  ];
  if (p.tiers.length) and.push({ tier: { $in: p.tiers } });
  if (p.unassignedNoPr) and.push({ isAssigned: false }, { linkedPrAttempts: 0 });
  const floor = healthFloor(p);
  if (floor > 0) and.push(healthClause(floor));
  if (p.labels.length) and.push({ labels: { $in: p.labels } });
  if (p.minStars !== undefined) and.push({ 'repo.stars': { $gte: p.minStars } });
  if (p.maxStars !== undefined) and.push({ 'repo.stars': { $lte: p.maxStars } });
  if (p.licenses.length) and.push({ 'repo.license': { $in: p.licenses } });
  if (p.pushedWithinDays !== undefined) and.push({ 'repo.pushedAt': { $gte: new Date(ctx.now.getTime() - p.pushedWithinDays * DAY) } });
  if (p.maxReplyHours !== undefined) and.push({ 'repo.medianReplyHours': { $lte: p.maxReplyHours } });
  if (p.minMergeRate !== undefined) and.push({ 'repo.mergeRate': { $gte: p.minMergeRate } });
  if (p.maxIssueAgeDays !== undefined) and.push({ createdAtGh: { $gte: new Date(ctx.now.getTime() - p.maxIssueAgeDays * DAY) } });
  if (p.maxComments !== undefined) and.push({ commentsCount: { $lte: p.maxComments } });
  if (p.hasContributing !== undefined) and.push({ 'repo.hasContributing': p.hasContributing });
  if (p.aiPolicy.length) and.push({ 'repo.aiPolicy': { $in: p.aiPolicy } });
  if (p.tech.length) and.push({ 'repo.detectedTech': { $in: p.tech } });
  if (p.work.length) and.push(workClause(p.work));
  if (p.languages.length) and.push({ 'repo.primaryLanguage': { $in: p.languages } });
  if (ctx.excludeIssueIds?.length) and.push({ _id: { $nin: ctx.excludeIssueIds } });
  return { $and: and };
}

/** The level-gated set before any optional filter (used for the filter options/facets). */
export function buildBaseFilter(ctx: { userLevel: number; repoIds: Types.ObjectId[]; showEasier: boolean }) {
  const { own, easier, nextEasy } = allowedLevels(ctx.userLevel, ctx.showEasier);
  const or: Record<string, unknown>[] = [{ level: { $in: [...own, ...easier] } }];
  if (nextEasy !== null) or.push({ level: nextEasy, tier: 'EASY' });
  return { repoId: { $in: ctx.repoIds }, state: 'open' as const, $or: or };
}

/** True when any optional view filter narrows the list (used to suggest clearing filters). */
export function hasViewFilters(p: FeedParams): boolean {
  return Boolean(
    p.levels.length ||
      p.tiers.length ||
      p.minPoints !== undefined ||
      p.labels.length ||
      p.minStars !== undefined ||
      p.maxStars !== undefined ||
      p.licenses.length ||
      p.pushedWithinDays !== undefined ||
      p.maxReplyHours !== undefined ||
      p.minMergeRate !== undefined ||
      p.maxIssueAgeDays !== undefined ||
      p.maxComments !== undefined ||
      p.hasContributing !== undefined ||
      p.aiPolicy.length ||
      p.tech.length ||
      p.work.length ||
      p.languages.length,
  );
}
