import type { Types } from 'mongoose';
import { classifyIssue, health } from '../classify/index.js';
import { workKinds } from '../suggest/interests.js';
import { starterRepos as defaultStarterRepos, type CacheConfig } from '../config/index.js';
import type { GitHubClient } from '../github/client.js';
import {
  competitionFrom,
  mapIssueSearchItem,
  mapRepoDetails,
  mapRepoSearchItem,
  repoFullNameOfIssue,
  repoSnapshot,
  type GqlIssueCompetition,
  type GqlRepoDetails,
  type RestIssueItem,
  type RestRepoItem,
} from '../github/mappers.js';
import { DISCOVERY_LABELS, ISSUE_COMPETITION_QUERY, batchReposByQueryLength, issueSearchQuery, labelledIssueSearchQuery, repoDetailsQuery, repoSearchQuery } from '../github/queries.js';
import { FetchCache, type FetchStep } from '../models/FetchCache.js';
import { Issue } from '../models/Issue.js';
import { Repo } from '../models/Repo.js';
import { Claim } from '../models/Claim.js';
import type { FetchFilters } from './searchKey.js';

export interface FetchJobDeps {
  gh: GitHubClient;
  cfg: CacheConfig;
  starterRepos?: { fullName: string; practice: boolean }[];
  now?: () => Date;
  log?: (msg: string) => void;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const QUALIFIERS = ['good-first-issues', 'help-wanted-issues'] as const;
// GraphQL requests in flight at once (well under GitHub's concurrency limits)
const PARALLEL_GRAPHQL = 3;

/** Picks `n` items spread evenly across a list (so a search covers small, mid-size and big repos). */
export function spreadPick<T>(items: T[], n: number): T[] {
  if (items.length <= n) return items;
  return Array.from({ length: n }, (_, i) => items[Math.floor((i * items.length) / n)]);
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  });
  await Promise.all(workers);
}

type RepoDoc = InstanceType<typeof Repo>;

/** Copies each repo's filter fields onto its issues. */
async function snapshotIssuesOf(repos: RepoDoc[]): Promise<void> {
  if (repos.length)
    await Issue.bulkWrite(repos.map((r) => ({ updateMany: { filter: { repoId: r._id }, update: { $set: { repo: repoSnapshot(r) } } } })));
}

/** (Re)classifies every issue of these repos with what we currently know about the repo. Returns the count. */
async function classifyIssuesOf(repos: RepoDoc[]): Promise<number> {
  const repoIds = repos.map((r) => r._id);
  const repoById = new Map(repos.map((r) => [String(r._id), r]));
  const toClassify = await Issue.find({ repoId: { $in: repoIds } }).select('rawLabels body commentsCount repoId title').lean();
  const classifyOps = toClassify.flatMap((issue) => {
    const repo = repoById.get(String(issue.repoId));
    if (!repo) return [];
    const c = classifyIssue(
      { rawLabels: issue.rawLabels, body: issue.body ?? '', commentsCount: issue.commentsCount },
      { stars: repo.stars, contributorsCount: repo.contributorsCount, isPractice: repo.isPractice },
    );
    return [
      {
        updateOne: {
          filter: { _id: issue._id },
          update: {
            $set: {
              labels: c.labels,
              complexity: c.complexity,
              level: c.level,
              tier: c.tier,
              difficultySource: c.difficultySource,
              isDocsOnly: c.isDocsOnly,
              work: workKinds({ labels: c.labels, rawLabels: issue.rawLabels, isDocsOnly: c.isDocsOnly, title: issue.title }),
              basePoints: c.basePoints,
            },
          },
        },
      },
    ];
  });
  if (classifyOps.length) await Issue.bulkWrite(classifyOps);
  return toClassify.length;
}

/**
 * Fetches repos and issues for one search from GitHub and stores them (classified) in MongoDB.
 * Steps: A repos → B issues → C repo details/health → C2 competition → D classify.
 * Throws on fatal errors; the caller records FAILED.
 */
export async function runFetchJob(deps: FetchJobDeps, searchKey: string, filters: FetchFilters): Promise<void> {
  const { gh, cfg } = deps;
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? (() => undefined);
  let searchCalls = 0;
  const jobStarted = Date.now();
  const timings: string[] = [];
  let stepStarted = Date.now();
  let currentStep: FetchStep = 'queued';
  const step = (s: FetchStep) => {
    if (currentStep !== 'queued') timings.push(`${currentStep} ${((Date.now() - stepStarted) / 1000).toFixed(1)}s`);
    currentStep = s;
    stepStarted = Date.now();
    return FetchCache.updateOne({ searchKey }, { $set: { status: 'RUNNING', step: s } }); // heartbeat
  };

  // ---- A: repos ---------------------------------------------------------------------------
  await step('repos');
  const pushedAfter = new Date(now().getTime() - cfg.pushedWithinDays * DAY).toISOString().slice(0, 10);
  const found = new Map<string, RestRepoItem>();
  // GitHub's own match count per language and topic (the larger of the two qualifiers): a floor for "repos on GitHub"
  const matched = new Map<string, number>();
  for (const language of filters.languages)
    for (const qualifier of QUALIFIERS)
      for (const topic of filters.topics.length ? filters.topics : [undefined]) {
        const res = await gh.searchRepos(repoSearchQuery({ language, minStars: filters.minStars, pushedAfter, qualifier, topic }));
        searchCalls++;
        for (const item of res.items as RestRepoItem[]) if (!item.archived) found.set(item.full_name.toLowerCase(), item);
        const key = `${language}|${topic ?? ''}`;
        matched.set(key, Math.max(matched.get(key) ?? 0, (res as { total_count?: number }).total_count ?? 0));
      }

  const picked = spreadPick(
    [...found.values()].sort((a, b) => b.stargazers_count - a.stargazers_count),
    cfg.maxReposPerSearch,
  );
  const practiceNames = new Set<string>();
  let starterAdded = 0; // starter repos that weren't in the search results
  for (const starter of deps.starterRepos ?? defaultStarterRepos) {
    const lower = starter.fullName.toLowerCase();
    if (found.has(lower) && picked.some((p) => p.full_name.toLowerCase() === lower)) {
      if (starter.practice) practiceNames.add(lower);
      continue;
    }
    const [owner, name] = starter.fullName.split('/');
    const item = (await gh.getRepo(owner, name).catch(() => null)) as RestRepoItem | null;
    if (item && filters.languages.includes((item.language ?? '').toLowerCase())) {
      picked.push(item);
      starterAdded++;
      if (starter.practice) practiceNames.add(lower);
    }
  }

  if (picked.length > 0) {
    await Repo.bulkWrite(
      picked.map((item) => {
        const mapped = mapRepoSearchItem(item);
        return {
          updateOne: {
            filter: { nodeId: mapped.nodeId },
            update: { $set: { ...mapped, isPractice: practiceNames.has(mapped.fullNameLower) } },
            upsert: true,
          },
        };
      }),
    );
  }
  const repos = await Repo.find({ fullNameLower: { $in: picked.map((p) => p.full_name.toLowerCase()) } });
  const repoByName = new Map(repos.map((r) => [r.fullNameLower, r]));
  const repoIds = repos.map((r) => r._id);
  log(`[fetch ${searchKey}] ${found.size} repos found, ${repos.length} kept`);

  // ---- B: issues --------------------------------------------------------------------------
  // The repos are known now: saved at once so the progress panel can say how many
  // Always on GitHub ≥ read ≥ kept: the two qualifiers' lists overlap, so their counts only give a floor, and the
  // starter repos come on top of the search results
  const reposSeen = found.size + starterAdded;
  const progress = { reposOnGitHub: Math.max([...matched.values()].reduce((a, b) => a + b, 0), reposSeen), reposSeen };
  await FetchCache.updateOne({ searchKey }, { $set: { repoIds, progress } });
  await step('issues');
  const seen = new Set<string>();
  const store = async (items: RestIssueItem[]) => {
    const ops = items.filter((i) => !i.pull_request).flatMap((item) => {
      const repo = repoByName.get(repoFullNameOfIssue(item).toLowerCase());
      if (!repo) return [];
      seen.add(item.node_id);
      return [{ updateOne: { filter: { nodeId: item.node_id }, update: { $set: { ...mapIssueSearchItem(item), repoId: repo._id, lastCheckedAt: now() } }, upsert: true } }];
    });
    if (ops.length) await Issue.bulkWrite(ops);
  };
  const completeRepoIds: Types.ObjectId[] = [];
  for (const batch of batchReposByQueryLength(
    repos.map((r) => r.fullName),
    cfg.searchQueryMaxChars,
    cfg.maxReposPerIssueQuery,
  )) {
    let fetched = 0;
    let total = 0;
    let incomplete = false;
    for (let page = 1; page <= cfg.issuePagesPerQuery; page++) {
      const res = await gh.searchIssues(issueSearchQuery(batch), page, 'created');
      searchCalls++;
      total = res.total_count;
      incomplete ||= res.incomplete_results;
      await store(res.items as RestIssueItem[]);
      fetched += res.items.length;
      if (res.items.length < 100) break;
    }
    // Only when we saw *every* match can we tell that missing issues were closed, assigned or got a PR.
    if (!incomplete && fetched >= total) completeRepoIds.push(...batch.map((n) => repoByName.get(n.toLowerCase())!._id));
  }
  // Too few issues: widen with a labelled, language-wide issue search (performance, bug, …) so the user isn't left with nothing
  if (seen.size < cfg.minIssuesBeforeLabelSearch) {
    for (const language of filters.languages) {
      const res = await gh.searchIssues(labelledIssueSearchQuery(language, DISCOVERY_LABELS, pushedAfter), 1, 'updated');
      searchCalls++;
      const items = (res.items as RestIssueItem[]).filter((i) => !i.pull_request);
      const wanted = [...new Set(items.map((i) => repoFullNameOfIssue(i).toLowerCase()))].filter((n) => !repoByName.has(n)).slice(0, cfg.labelSearchMaxNewRepos);
      const added: RestRepoItem[] = [];
      for (const name of wanted) {
        const [owner, repoName] = name.split('/');
        const item = (await gh.getRepo(owner, repoName).catch(() => null)) as RestRepoItem | null;
        if (item && !item.archived && item.stargazers_count >= filters.minStars && (item.language ?? '').toLowerCase() === language) added.push(item);
      }
      if (added.length) {
        await Repo.bulkWrite(added.map((item) => {
          const mapped = mapRepoSearchItem(item);
          return { updateOne: { filter: { nodeId: mapped.nodeId }, update: { $set: { ...mapped, isPractice: false } }, upsert: true } };
        }));
        const fresh = await Repo.find({ fullNameLower: { $in: added.map((a) => a.full_name.toLowerCase()) } });
        for (const r of fresh) if (!repoByName.has(r.fullNameLower)) { repoByName.set(r.fullNameLower, r); repos.push(r); repoIds.push(r._id); }
      }
      await store(items);
    }
    log(`[fetch ${searchKey}] only ${seen.size} issues: widened with labelled search`);
  }
  // Claimed issues are never deleted: the user's tracker keeps pointing at them
  const claimedIssueIds = await Claim.distinct('issueId');
  if (completeRepoIds.length)
    await Issue.deleteMany({ repoId: { $in: completeRepoIds }, nodeId: { $nin: [...seen] }, _id: { $nin: claimedIssueIds } });

  // Early results: classify with what we know so far, so the page can show issues while details load
  await snapshotIssuesOf(repos);
  await classifyIssuesOf(repos);
  await FetchCache.updateOne({ searchKey }, { $set: { repoIds, partialAt: now() } });

  // ---- C: repo details + health (only for stale stats) -------------------------------------
  await step('details');
  const statsCutoff = new Date(now().getTime() - cfg.repoStatsTtlDays * DAY);
  const stale = repos.filter((r) => !r.statsRefreshedAt || r.statsRefreshedAt < statsCutoff);
  const details = new Map<string, GqlRepoDetails>();
  const fetchDetails = async (batch: typeof stale): Promise<void> => {
    if (batch.length === 0) return;
    try {
      const data = await gh.graphql<Record<string, GqlRepoDetails | null>>(
        repoDetailsQuery(batch.map((r) => ({ owner: r.fullName.split('/')[0], name: r.fullName.split('/')[1] }))),
      );
      batch.forEach((r, i) => {
        const d = data[`r${i}`];
        if (d) details.set(r.fullNameLower, d);
      });
    } catch (err) {
      if (batch.length === 1) return log(`[fetch ${searchKey}] details failed for ${batch[0].fullName}: ${(err as Error).message}`);
      const mid = Math.ceil(batch.length / 2); // too heavy or one bad repo: split and retry
      await fetchDetails(batch.slice(0, mid));
      await fetchDetails(batch.slice(mid));
    }
  };
  const detailBatches: (typeof stale)[] = [];
  for (let i = 0; i < stale.length; i += cfg.graphqlRepoBatchSize) detailBatches.push(stale.slice(i, i + cfg.graphqlRepoBatchSize));
  await pool(detailBatches, PARALLEL_GRAPHQL, fetchDetails);

  await pool(stale, 4, async (repo) => {
    const d = details.get(repo.fullNameLower);
    if (!d) return;
    const [owner, name] = repo.fullName.split('/');
    const contributorsCount = await gh.getContributorsCount(owner, name).catch(() => undefined);
    const mapped = mapRepoDetails(d);
    Object.assign(repo, mapped, { contributorsCount, statsRefreshedAt: now() });
    repo.health = health(
      {
        pushedAt: repo.pushedAt ?? new Date(0),
        medianReplyHours: repo.medianReplyHours,
        mergeRate: repo.mergeRate,
        hasContributing: repo.hasContributing,
        hasCoc: repo.hasCoc,
        hasCi: repo.hasCi,
        license: repo.license,
      },
      now(),
    );
    // A direct update, not save(): another fetch may be updating this same repo right now (overlapping searches),
    // and save() would fail with a version conflict
    const stats: Record<string, unknown> = { ...mapped, contributorsCount, statsRefreshedAt: repo.statsRefreshedAt, health: repo.health };
    for (const k of Object.keys(stats)) if (stats[k] === undefined) delete stats[k];
    await Repo.updateOne({ _id: repo._id }, { $set: stats });
  });

  // Every issue carries a fresh copy of its repo's filter fields
  await snapshotIssuesOf(repos);

  // ---- C2: competition (claim comments, PRs mentioning the issue) -------------------------
  await step('competition');
  const competitionCutoff = new Date(now().getTime() - cfg.issueTtlHours * HOUR);
  const needCompetition = await Issue.find({
    repoId: { $in: repoIds },
    state: 'open',
    $or: [{ competitionCheckedAt: null }, { competitionCheckedAt: { $lt: competitionCutoff } }],
  })
    .select('nodeId')
    .limit(500)
    .lean();
  const idChunks: string[][] = [];
  for (let i = 0; i < needCompetition.length; i += cfg.competitionBatchSize) idChunks.push(needCompetition.slice(i, i + cfg.competitionBatchSize).map((n) => n.nodeId));
  await pool(idChunks, PARALLEL_GRAPHQL, async (ids) => {
    try {
      const data = await gh.graphql<{ nodes: (GqlIssueCompetition | null)[] }>(ISSUE_COMPETITION_QUERY, { ids });
      const ops = data.nodes.filter((n): n is GqlIssueCompetition => Boolean(n?.id)).map((node) => ({
        updateOne: { filter: { nodeId: node.id }, update: { $set: { ...competitionFrom(node), competitionCheckedAt: now() } } },
      }));
      if (ops.length) await Issue.bulkWrite(ops);
    } catch (err) {
      log(`[fetch ${searchKey}] competition batch failed: ${(err as Error).message}`); // not fatal
    }
  });

  // ---- D: classify --------------------------------------------------------------------------
  await step('classify');
  const issueCount = await classifyIssuesOf(repos);

  await FetchCache.updateOne(
    { searchKey },
    {
      $set: {
        status: 'DONE',
        durationMs: Date.now() - jobStarted,
        step: 'done',
        fetchedAt: now(),
        repoIds,
        counts: { repos: repos.length, issues: issueCount, searchCalls },
        error: null,
      },
    },
  );
  timings.push(`${currentStep} ${((Date.now() - stepStarted) / 1000).toFixed(1)}s`); // last step (no status write: the job is DONE)
  log(`[fetch ${searchKey}] done: ${repos.length} repos, ${issueCount} issues, ${searchCalls} search calls (${timings.join(', ')})`);

  // Data hygiene: drop issues nobody has seen for a long time (Claims keep their own snapshot).
  await Issue.deleteMany({ lastCheckedAt: { $lt: new Date(now().getTime() - cfg.staleIssueDays * DAY) }, _id: { $nin: await Claim.distinct('issueId') } });
}
