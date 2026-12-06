import type { Types } from 'mongoose';
import { cacheConfig as defaultCacheConfig, type CacheConfig, type PlanName } from '../config/index.js';
import { GitHubRateLimitError, type GitHubClient } from '../github/client.js';
import { isGitHubAuthError, TokenRevokedError } from '../github/clientFor.js';
import { FetchCache } from '../models/FetchCache.js';
import { UsageCounter } from '../models/UsageCounter.js';
import { limitsFor } from '../plans/plans.js';
import { consume, utcDay, type QuotaResult } from '../plans/quota.js';
import { runFetchJob } from './fetchJob.js';
import { JobRunner } from './jobRunner.js';
import { buildSearchKey, normalizeFilters, watchKey, type FetchFilters } from './searchKey.js';

export class PlanLimitError extends Error {
  constructor(
    readonly feature: string,
    readonly limit: number,
  ) {
    super(`Your plan allows at most ${limit} for ${feature}`);
  }
}

export class QuotaExceededError extends Error {
  constructor(readonly quota: QuotaResult) {
    super("You've used all of today's fresh searches");
  }
}

export interface SearchStatus {
  searchKey: string;
  status: 'NONE' | 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';
  step?: string;
  fetchedAt: Date | null;
  error: string | null;
  /** True when results from an earlier fetch exist (shown while a refresh runs). */
  hasResults: boolean;
  counts?: { repos?: number | null; issues?: number | null; searchCalls?: number | null } | null;
  /** How long the last finished fetch took */
  durationMs?: number | null;
  /** True when running this search now costs no quota: its results are still fresh, or a fetch is already running (you join it). */
  free: boolean;
}

export interface SearchResult extends SearchStatus {
  /** Set when the user is out of quota and gets the older shared results instead. */
  stale?: boolean;
  quota?: Pick<QuotaResult, 'used' | 'limit' | 'resetsAt'>;
}

export interface SearchServiceDeps {
  clientFor(userId: Types.ObjectId): Promise<GitHubClient>;
  markTokenRevoked(userId: Types.ObjectId): Promise<void>;
  cfg?: CacheConfig;
  now?: () => Date;
  log?: (msg: string) => void;
}

const isDuplicateKey = (err: unknown) => (err as { code?: number })?.code === 11000;

/** On startup: jobs that were running when the server stopped will never finish. */
export async function resetOrphanedJobs(): Promise<number> {
  const res = await FetchCache.updateMany(
    { status: { $in: ['PENDING', 'RUNNING'] } },
    { $set: { status: 'FAILED', error: 'The server restarted during this fetch. Please search again.' } },
  );
  return res.modifiedCount;
}

/** A short, user-facing message for a failed GitHub fetch (rate limit, revoked access, or anything else). */
export function friendlyFetchError(err: unknown): string {
  if (err instanceof GitHubRateLimitError) return err.message;
  if (err instanceof TokenRevokedError || isGitHubAuthError(err)) return 'GitHub access for this search was revoked. Please sign in again and retry.';
  return 'Fetching from GitHub failed. Please try again in a few minutes.';
}

/** Starts, reuses and reports on GitHub fetches, sharing one cached result per distinct search across all players. */
export function createSearchService(deps: SearchServiceDeps) {
  const cfg = deps.cfg ?? defaultCacheConfig;
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? ((m: string) => console.info(m));
  const runner = new JobRunner(cfg.maxConcurrentFetchJobs);

  const liveCutoff = () => new Date(now().getTime() - cfg.runningTimeoutMinutes * 60_000);

  function toStatus(searchKey: string, doc: InstanceType<typeof FetchCache> | null): SearchStatus {
    if (!doc) return { searchKey, status: 'NONE', fetchedAt: null, error: null, hasResults: false, free: false };
    let status = doc.status as SearchStatus['status'];
    let error = doc.error ?? null;
    if ((status === 'PENDING' || status === 'RUNNING') && doc.updatedAt < liveCutoff()) {
      status = 'FAILED'; // heartbeat stopped: the job died
      error = 'This fetch stopped unexpectedly. Please search again.';
    }
    const fresh = status === 'DONE' && Boolean(doc.fetchedAt) && now().getTime() - doc.fetchedAt!.getTime() < cfg.issueTtlHours * 3_600_000;
    const free = fresh || status === 'PENDING' || status === 'RUNNING';
    return { searchKey, status, step: doc.step ?? undefined, fetchedAt: doc.fetchedAt ?? null, error, hasResults: Boolean(doc.fetchedAt || doc.partialAt), counts: doc.counts, durationMs: doc.durationMs ?? null, free };
  }

  async function status(filtersOrKey: FetchFilters | string): Promise<SearchStatus> {
    const searchKey = typeof filtersOrKey === 'string' ? filtersOrKey : buildSearchKey(filtersOrKey);
    return toStatus(searchKey, await FetchCache.findOne({ searchKey }));
  }

  async function refund(userId: Types.ObjectId) {
    await UsageCounter.updateOne({ userId, day: utcDay(now()), 'counters.freshFetches': { $gt: 0 } }, { $inc: { 'counters.freshFetches': -1 } });
  }

  async function execute(userId: Types.ObjectId, searchKey: string, filters: FetchFilters, watchRepos?: string[]) {
    try {
      await FetchCache.updateOne({ searchKey }, { $set: { status: 'RUNNING', step: 'repos' } });
      const gh = await deps.clientFor(userId);
      await runFetchJob({ gh, cfg, now, log, watchRepos }, searchKey, filters);
    } catch (err) {
      if (err instanceof TokenRevokedError || isGitHubAuthError(err)) await deps.markTokenRevoked(userId).catch(() => undefined);
      log(`[fetch ${searchKey}] FAILED: ${(err as Error).message}`);
      await FetchCache.updateOne({ searchKey }, { $set: { status: 'FAILED', error: friendlyFetchError(err) } }).catch(() => undefined);
    }
  }

  /**
   * Starts (or reuses) a fetch for these filters. A fresh shared cache and joining a running job are
   * free; starting a job or forcing a refresh uses one of the user's daily fresh searches.
   */
  async function search(user: { _id: Types.ObjectId }, plan: PlanName, rawFilters: FetchFilters, force = false, watchRepos?: string[]): Promise<SearchResult> {
    // Watch mode fetches exactly the user's own repos, under a key of their own
    const filters = watchRepos ? { languages: [], minStars: 0, topics: [] } : normalizeFilters(rawFilters);
    const limits = limitsFor(plan);
    if (!watchRepos && limits.maxLanguagesPerSearch !== null && filters.languages.length > limits.maxLanguagesPerSearch)
      throw new PlanLimitError('maxLanguagesPerSearch', limits.maxLanguagesPerSearch);

    const searchKey = watchRepos ? watchKey(user._id) : buildSearchKey(filters);
    const cache = await FetchCache.findOne({ searchKey });
    const current = toStatus(searchKey, cache);
    const fresh = current.status === 'DONE' && cache?.fetchedAt && now().getTime() - cache.fetchedAt.getTime() < cfg.issueTtlHours * 3_600_000;
    if (fresh && !force) return current;
    if (current.status === 'PENDING' || current.status === 'RUNNING') return current; // join, free

    const quota = await consume(user._id, 'freshFetches', limits.freshFetchesPerDay, now());
    const quotaInfo = { used: quota.used, limit: quota.limit, resetsAt: quota.resetsAt };
    if (!quota.allowed) {
      if (current.hasResults) return { ...current, status: 'DONE', stale: true, quota: quotaInfo };
      throw new QuotaExceededError(quota);
    }

    let claimed;
    try {
      claimed = await FetchCache.findOneAndUpdate(
        { searchKey, $nor: [{ status: { $in: ['PENDING', 'RUNNING'] }, updatedAt: { $gt: liveCutoff() } }] },
        { $set: { status: 'PENDING', step: 'queued', error: null, filters, startedBy: user._id } },
        { upsert: true, returnDocument: 'after' },
      );
    } catch (err) {
      if (!isDuplicateKey(err)) throw err;
      claimed = null; // someone else created it a moment ago
    }
    if (!claimed) {
      await refund(user._id); // we didn't start anything
      return { ...(await status(searchKey)), quota: quotaInfo };
    }

    void runner.run(() => execute(user._id, searchKey, filters, watchRepos));
    return { ...toStatus(searchKey, claimed), hasResults: current.hasResults, quota: quotaInfo };
  }

  return { search, status, runner };
}

export type SearchService = ReturnType<typeof createSearchService>;
