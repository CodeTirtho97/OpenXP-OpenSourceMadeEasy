import mongoose from 'mongoose';
import type { AppConfig } from '../appConfig.js';
import { databaseSize, FREE_TIER_MB } from '../dbStats.js';
import type { GitHubClient } from '../github/client.js';
import { FetchCache } from '../models/FetchCache.js';
import { SystemEvent } from '../models/SystemEvent.js';
import { User } from '../models/User.js';
import { HEARTBEAT_MS, lastHeartbeat } from './heartbeat.js';

export type CheckStatus = 'ok' | 'warn' | 'down';
export interface Check {
  id: string;
  name: string;
  status: CheckStatus;
  /** One short line: the headline number or state */
  headline: string;
  /** Plain-words explanation, especially when it's not ok */
  note: string;
  facts: { label: string; value: string }[];
}

export interface CheckDeps {
  config: AppConfig;
  version: string;
  startedAt: number;
  /** The search job runner (in this process) */
  jobs: { active: number; queued: number } | null;
  /** The signed-in admin's own GitHub client, for the rate-limit check */
  github: () => Promise<GitHubClient>;
}

const HOUR = 3600_000;
const mins = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)}s` : ms < HOUR ? `${Math.round(ms / 60_000)} min` : ms < 48 * HOUR ? `${(ms / HOUR).toFixed(1)} h` : `${Math.round(ms / (24 * HOUR))} days`);
const ago = (d: Date | null | undefined, now: number) => (d ? `${mins(now - d.getTime())} ago` : 'never');

function server(deps: CheckDeps, now: number): Check {
  const mem = process.memoryUsage();
  const rssMb = Math.round(mem.rss / 1024 / 1024);
  return {
    id: 'server',
    name: 'API server',
    status: 'ok',
    headline: `Up ${mins(now - deps.startedAt)}`,
    note: 'Answering requests.',
    facts: [
      { label: 'Version', value: `v${deps.version}` },
      { label: 'Memory', value: `${rssMb} MB` },
      { label: 'Node', value: process.version },
      { label: 'Mode', value: deps.config.nodeEnv },
    ],
  };
}

async function database(): Promise<Check> {
  const up = mongoose.connection.readyState === 1;
  const size = up ? await databaseSize().catch(() => null) : null;
  if (!up || !size)
    return { id: 'database', name: 'Database', status: 'down', headline: 'Not connected', note: 'MongoDB is unreachable. Sign-in and all player data are unavailable until it reconnects.', facts: [] };
  const status: CheckStatus = size.pct >= 80 ? 'warn' : 'ok';
  return {
    id: 'database',
    name: 'Database',
    status,
    headline: `${size.usedMb.toFixed(1)} MB of ${FREE_TIER_MB} MB`,
    note: status === 'warn' ? `Over 80% of the Atlas free tier (${size.pct}%). Upgrade, or lower staleIssueDays in cache.json.` : `Connected | ${size.pct}% of the free tier used.`,
    facts: [
      { label: 'Issues', value: size.counts.issues.toLocaleString() },
      { label: 'Repos', value: size.counts.repos.toLocaleString() },
      { label: 'Players', value: size.counts.users.toLocaleString() },
      { label: 'Claims', value: size.counts.claims.toLocaleString() },
      { label: 'Pull requests', value: size.counts.pullrequests.toLocaleString() },
      { label: 'Sessions', value: size.counts.sessions.toLocaleString() },
    ],
  };
}

async function github(deps: CheckDeps, now: number): Promise<Check> {
  const revoked = await User.countDocuments({ tokenInvalid: true }).catch(() => 0);
  const revokedFact = { label: 'Players to re-sign-in', value: String(revoked) };
  try {
    const r = await (await deps.github()).getRateLimit();
    const core = r.core;
    const search = r.search;
    const low = core.remaining < core.limit * 0.1 || search.remaining === 0;
    const reset = new Date(core.reset * 1000);
    return {
      id: 'github',
      name: 'GitHub API',
      status: low ? 'warn' : 'ok',
      headline: `${core.remaining.toLocaleString()} / ${core.limit.toLocaleString()} calls left`,
      note: low ? `Your token's budget is nearly used up. It resets in ${mins(reset.getTime() - now)}.` : 'Reachable. Budget shown for your own token (each player has their own).',
      facts: [
        { label: 'Search calls left', value: `${search.remaining} / ${search.limit}` },
        { label: 'GraphQL left', value: r.graphql ? `${r.graphql.remaining.toLocaleString()} / ${r.graphql.limit.toLocaleString()}` : 'n/a' },
        { label: 'Resets in', value: mins(Math.max(0, reset.getTime() - now)) },
        revokedFact,
      ],
    };
  } catch (err) {
    return { id: 'github', name: 'GitHub API', status: 'down', headline: 'Unreachable', note: `Couldn't reach GitHub with your token: ${(err as Error).message}`, facts: [revokedFact] };
  }
}

async function searches(deps: CheckDeps, now: number): Promise<Check> {
  const since = new Date(now - 24 * HOUR);
  const [done, failed, lastFail, lastDone] = await Promise.all([
    FetchCache.countDocuments({ status: 'DONE', fetchedAt: { $gte: since } }),
    FetchCache.countDocuments({ status: 'FAILED', updatedAt: { $gte: since } }),
    FetchCache.findOne({ status: 'FAILED' }).sort({ updatedAt: -1 }).select('error updatedAt').lean(),
    FetchCache.findOne({ status: 'DONE' }).sort({ fetchedAt: -1 }).select('fetchedAt').lean(),
  ]);
  const total = done + failed;
  const failing = failed >= 2 && failed / Math.max(1, total) > 0.25;
  return {
    id: 'searches',
    name: 'Issue searches',
    status: failing ? 'warn' : 'ok',
    headline: `${done} done, ${failed} failed (24 h)`,
    note: failing ? `More than a quarter of searches failed. Last error: ${lastFail?.error ?? 'unknown'}` : deps.jobs?.active ? 'Searching right now.' : 'Idle and ready.',
    facts: [
      { label: 'Running now', value: String(deps.jobs?.active ?? 0) },
      { label: 'Waiting', value: String(deps.jobs?.queued ?? 0) },
      { label: 'Last finished', value: ago(lastDone?.fetchedAt, now) },
      { label: 'Last failure', value: lastFail ? `${ago(lastFail.updatedAt, now)}${lastFail.error ? `: ${lastFail.error.slice(0, 80)}` : ''}` : 'none' },
    ],
  };
}

async function prSync(now: number): Promise<Check> {
  const since = new Date(now - 24 * HOUR);
  const [synced, never, latest] = await Promise.all([
    User.countDocuments({ lastPrSyncAt: { $gte: since } }),
    User.countDocuments({ lastPrSyncAt: { $exists: false } }),
    User.findOne({ lastPrSyncAt: { $exists: true } }).sort({ lastPrSyncAt: -1 }).select('lastPrSyncAt').lean(),
  ]);
  return {
    id: 'pr-sync',
    name: 'PR sync',
    status: 'ok',
    headline: `${synced} player(s) synced in 24 h`,
    note: 'Merged PRs and XP come in at sign-in (free) and from the Sync button.',
    facts: [
      { label: 'Latest sync', value: ago(latest?.lastPrSyncAt, now) },
      { label: 'Never synced', value: String(never) },
    ],
  };
}

async function stability(now: number): Promise<Check> {
  const since = new Date(now - 24 * HOUR);
  const [errors, outages, beat] = await Promise.all([
    SystemEvent.countDocuments({ kind: 'error', at: { $gte: since } }),
    SystemEvent.find({ kind: { $in: ['downtime', 'db-down'] }, at: { $gte: since } }).select('durationMs').lean(),
    lastHeartbeat().catch(() => null),
  ]);
  const downMin = Math.round(outages.reduce((t, o) => t + (o.durationMs ?? 0), 0) / 60_000);
  const status: CheckStatus = errors || outages.length ? 'warn' : 'ok';
  return {
    id: 'stability',
    name: 'Errors and downtime',
    status,
    headline: status === 'ok' ? 'Clean for 24 h' : `${errors} error(s), ${downMin} min down (24 h)`,
    note: status === 'ok' ? 'No errors or outages recorded in the last 24 hours.' : 'See Incidents below for what happened and when.',
    facts: [
      { label: 'Errors (24 h)', value: String(errors) },
      { label: 'Outages (24 h)', value: outages.length ? `${outages.length} (${downMin} min)` : '0' },
      { label: 'Last heartbeat', value: beat ? ago(beat, now) : 'not yet' },
      { label: 'Heartbeat every', value: mins(HEARTBEAT_MS) },
    ],
  };
}

function configuration(deps: CheckDeps): Check {
  const c = deps.config;
  const prod = c.nodeEnv === 'production';
  const rows: { label: string; ok: boolean; required: boolean }[] = [
    { label: 'GitHub OAuth app', ok: Boolean(c.githubClientId && c.githubClientSecret), required: true },
    { label: 'Session secret', ok: c.sessionSecret.length >= 32, required: true },
    { label: 'Token encryption key', ok: c.tokenKey.length === 32, required: true },
    { label: 'Admin ids', ok: c.adminIds.length > 0, required: true },
    { label: 'HTTPS origin', ok: !prod || c.appOrigin.startsWith('https://'), required: true },
    { label: 'Pro request email', ok: Boolean(c.proRequestEmail), required: false },
  ];
  const missingRequired = rows.filter((r) => r.required && !r.ok);
  const missingOptional = rows.filter((r) => !r.required && !r.ok);
  return {
    id: 'config',
    name: 'Configuration',
    status: missingRequired.length ? 'down' : missingOptional.length ? 'warn' : 'ok',
    headline: missingRequired.length ? `${missingRequired.length} required setting(s) missing` : 'All required settings present',
    note: missingRequired.length
      ? `Fix: ${missingRequired.map((r) => r.label).join(', ')}.`
      : missingOptional.length
        ? `Optional: ${missingOptional.map((r) => r.label).join(', ')} not set (Pro requests stay closed).`
        : 'Values are never shown here, only whether each one is set.',
    facts: rows.map((r) => ({ label: r.label, value: r.ok ? 'set' : r.required ? 'MISSING' : 'not set' })),
  };
}

/** Runs every check. Each one is independent: one failing never hides the others. */
export async function runChecks(deps: CheckDeps, now = Date.now()): Promise<Check[]> {
  const dbUp = mongoose.connection.readyState === 1;
  const safe = async (id: string, name: string, fn: () => Promise<Check>): Promise<Check> =>
    fn().catch((err) => ({ id, name, status: 'down' as const, headline: 'Check failed', note: (err as Error).message, facts: [] }));
  const skipped = (id: string, name: string): Check => ({ id, name, status: 'down', headline: 'Unknown', note: 'Needs the database, which is down.', facts: [] });
  return Promise.all([
    Promise.resolve(server(deps, now)),
    database(),
    dbUp ? safe('github', 'GitHub API', () => github(deps, now)) : skipped('github', 'GitHub API'),
    dbUp ? safe('searches', 'Issue searches', () => searches(deps, now)) : skipped('searches', 'Issue searches'),
    dbUp ? safe('pr-sync', 'PR sync', () => prSync(now)) : skipped('pr-sync', 'PR sync'),
    dbUp ? safe('stability', 'Errors and downtime', () => stability(now)) : skipped('stability', 'Errors and downtime'),
    Promise.resolve(configuration(deps)),
  ]);
}
