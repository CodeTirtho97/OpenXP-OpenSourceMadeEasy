import { Claim } from '../models/Claim.js';
import { FetchCache } from '../models/FetchCache.js';
import { Issue } from '../models/Issue.js';
import { Repo } from '../models/Repo.js';
import { SystemEvent } from '../models/SystemEvent.js';
import { databaseSize, FREE_TIER_MB } from '../dbStats.js';
import { clearControlCache } from './control.js';

/**
 * What an admin can clear from the database. Player data (accounts, claims, pull requests, XP) is never touched:
 * - searches:  the cached search runs; the next search for those filters fetches fresh from GitHub
 * - catalog:   stored repos and issues (and the search cache that points at them), keeping every issue a player
 *              tracks and its repo
 * - incidents: the control center's error and downtime log
 */
export const CLEAR_TARGETS = ['searches', 'catalog', 'incidents'] as const;
export type ClearTarget = (typeof CLEAR_TARGETS)[number];

/** Thrown when a clear would race a fetch job that is still writing repos and issues. */
export class JobsRunningError extends Error {
  constructor(readonly running: number) {
    super('A search is still fetching from GitHub. Try again when it has finished.');
  }
}

const ACTIVE_STATUSES: ('PENDING' | 'RUNNING')[] = ['PENDING', 'RUNNING'];
const ACTIVE = { status: { $in: ACTIVE_STATUSES } };

/** How full the database is, and how much of it each clearable kind of data takes (document counts). */
export async function storageOverview() {
  const [size, searches, repos, issues, trackedIssueIds, incidents, running] = await Promise.all([
    databaseSize(),
    FetchCache.estimatedDocumentCount(),
    Repo.estimatedDocumentCount(),
    Issue.estimatedDocumentCount(),
    Claim.distinct('issueId'),
    SystemEvent.estimatedDocumentCount(),
    FetchCache.countDocuments(ACTIVE),
  ]);
  return {
    usedMb: size ? Math.round(size.usedMb * 100) / 100 : null,
    freeTierMb: FREE_TIER_MB,
    pct: size?.pct ?? null,
    searches,
    repos,
    issues,
    trackedIssues: trackedIssueIds.length,
    incidents,
    runningSearches: running,
  };
}

/** Clears one kind of stored data (see CLEAR_TARGETS) and reports how many documents went. */
export async function clearStorage(target: ClearTarget, jobsInProcess: number): Promise<Record<string, number>> {
  if (target !== 'incidents') {
    const running = Math.max(jobsInProcess, await FetchCache.countDocuments(ACTIVE));
    if (running > 0) throw new JobsRunningError(running);
  }
  let removed: Record<string, number>;
  if (target === 'incidents') {
    removed = { incidents: (await SystemEvent.deleteMany({})).deletedCount };
  } else {
    // Never a running search: its job would keep writing to a record that no longer exists
    const searches = (await FetchCache.deleteMany({ status: { $nin: ['PENDING', 'RUNNING'] } })).deletedCount;
    removed = { searches };
    if (target === 'catalog') {
      // Issues players track stay (their Tracker and points depend on them), and so do those issues' repos
      const tracked = await Claim.distinct('issueId');
      const issues = (await Issue.deleteMany({ _id: { $nin: tracked } })).deletedCount;
      const keptRepoIds = await Issue.distinct('repoId');
      const repos = (await Repo.deleteMany({ _id: { $nin: keptRepoIds } })).deletedCount;
      removed = { searches, issues, repos };
    }
  }
  clearControlCache(); // the control center's counts are stale now
  return removed;
}
