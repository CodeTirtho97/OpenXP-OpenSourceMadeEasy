import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { Types } from 'mongoose';
import { Claim } from '../src/models/Claim.js';
import { DailyReport } from '../src/models/DailyReport.js';
import { FetchCache } from '../src/models/FetchCache.js';
import { PullRequest } from '../src/models/PullRequest.js';
import { SystemEvent } from '../src/models/SystemEvent.js';
import { SystemState } from '../src/models/SystemState.js';
import { UsageCounter } from '../src/models/UsageCounter.js';
import { User } from '../src/models/User.js';
import { clearControlCache } from '../src/monitor/control.js';
import { computeDayReport, ensureDailyReports } from '../src/monitor/daily.js';
import { recordEvent, resetEventLimits } from '../src/monitor/events.js';
import { DOWNTIME_AFTER_MS, recordStart } from '../src/monitor/heartbeat.js';
import { ADMIN_GITHUB_ID, onUnhandled, signIn, startDb, testApp } from './helpers.js';

const server = setupServer();
let stopDb: () => Promise<void>;
beforeAll(async () => {
  server.listen({ onUnhandledRequest: onUnhandled });
  stopDb = await startDb();
});
afterEach(() => server.resetHandlers());
afterAll(async () => {
  server.close();
  await stopDb();
});
beforeEach(async () => {
  resetEventLimits();
  clearControlCache();
  await Promise.all([User, PullRequest, Claim, UsageCounter, FetchCache, SystemEvent, SystemState, DailyReport].map((m) => (m as typeof User).deleteMany({})));
});

/** recordEvent writes in the background; wait for the count to settle. */
async function eventsWhen(filter: object, n: number) {
  for (let i = 0; i < 50; i++) {
    if ((await SystemEvent.countDocuments(filter)) >= n) break;
    await new Promise((r) => setTimeout(r, 20));
  }
  return SystemEvent.find(filter).sort({ at: 1 }).lean();
}

const DAY = '2026-11-20';
const at = (time: string) => new Date(`${DAY}T${time}Z`);
const oid = () => new Types.ObjectId();
const claimDoc = (userId: Types.ObjectId, state: string) => ({
  userId,
  issueId: oid(),
  state,
  locked: { level: 1, tier: 'EASY', basePoints: 10, userLevel: 1 },
  issueRef: { title: 't', url: 'u', repoFullName: 'x/y', number: 1 },
});

describe('system events', () => {
  it('stores errors, but at most 30 an hour, and notes how many were skipped', async () => {
    for (let i = 0; i < 35; i++) recordEvent({ kind: 'error', message: `boom ${i}`, source: 'GET /api/x' });
    const stored = await eventsWhen({ kind: 'error' }, 30);
    await new Promise((r) => setTimeout(r, 100));
    expect(await SystemEvent.countDocuments({ kind: 'error' })).toBe(30);
    expect(stored[0]).toMatchObject({ message: 'boom 0', source: 'GET /api/x' });
    expect(stored[0].expireAt.getTime()).toBeGreaterThan(Date.now() + 80 * 86_400_000); // kept ~90 days
  });

  it('a start after a long gap records the downtime; a quick restart does not', async () => {
    const now = new Date('2026-11-20T12:00:00Z');
    await SystemState.create({ _id: 'heartbeat', at: new Date(now.getTime() - 3 * 3600_000) });
    expect(await recordStart('1.0.0', now)).toBe(3 * 3600_000);
    const [down] = await eventsWhen({ kind: 'downtime' }, 1);
    expect(down).toMatchObject({ durationMs: 3 * 3600_000, message: 'The server was not running' });
    expect((await eventsWhen({ kind: 'start' }, 1))[0].message).toBe('Server started (v1.0.0)');

    const soon = new Date(now.getTime() + DOWNTIME_AFTER_MS - 1000);
    expect(await recordStart('1.0.0', soon)).toBeNull();
    expect(await SystemEvent.countDocuments({ kind: 'downtime' })).toBe(1);
    expect((await SystemState.findById('heartbeat').lean())!.at).toEqual(soon);
  });
});

describe('daily report', () => {
  it('counts a day: players, activity, merges and XP, errors, restarts and downtime inside the day', async () => {
    const [a, b] = await User.create([
      { githubId: 1, login: 'a', avatarUrl: '', createdAt: new Date('2026-11-01T00:00:00Z'), lastLoginAt: at('09:00:00') },
      { githubId: 2, login: 'b', avatarUrl: '', createdAt: at('10:00:00') },
    ]);
    await User.create({ githubId: 3, login: 'later', avatarUrl: '', createdAt: new Date('2026-11-25T00:00:00Z') });
    await UsageCounter.create({ userId: b._id, day: DAY, counters: { freshFetches: 3, prSyncs: 1 }, expireAt: new Date('2027-01-01') });
    await PullRequest.create([
      { userId: a._id, repoFullName: 'x/y', number: 1, url: 'u', title: 't', state: 'MERGED', awardedAt: at('11:00:00'), pointsAwarded: 40 },
      { userId: a._id, repoFullName: 'x/y', number: 2, url: 'u', title: 't', state: 'MERGED', awardedAt: at('12:00:00'), pointsAwarded: 20 },
      { userId: a._id, repoFullName: 'x/y', number: 3, url: 'u', title: 't', state: 'MERGED', awardedAt: new Date('2026-11-21T01:00:00Z'), pointsAwarded: 99 },
    ]);
    await Claim.create({ ...claimDoc(b._id, 'WATCHING'), createdAt: at('13:00:00') });
    // Insert directly: Mongoose would overwrite updatedAt with now
    await FetchCache.collection.insertOne({ searchKey: 'k', status: 'FAILED', updatedAt: at('14:00:00') });
    const exp = new Date('2027-01-01');
    await SystemEvent.create([
      { kind: 'error', at: at('15:00:00'), message: 'e', expireAt: exp },
      { kind: 'start', at: at('16:00:00'), message: 's', expireAt: exp },
      // An outage from 23:00 to 01:00 the next day: 60 minutes belong to this day
      { kind: 'downtime', at: new Date('2026-11-21T01:00:00Z'), from: at('23:00:00'), durationMs: 2 * 3600_000, message: 'd', expireAt: exp },
    ]);

    const r = await computeDayReport(DAY);
    expect(r).toMatchObject({ day: DAY, players: 2, newPlayers: 1, activePlayers: 2, searches: 3, searchesFailed: 1, prSyncs: 1, claims: 1, merges: 2, xpAwarded: 60, errorCount: 1, restarts: 1, downtimeMinutes: 60 });
  });

  it('writes reports for finished days only once, never for today, and nothing before the first player', async () => {
    await User.create({ githubId: 1, login: 'a', avatarUrl: '', createdAt: new Date('2026-11-25T08:00:00Z') });
    const now = new Date('2026-11-28T10:00:00Z');
    expect((await ensureDailyReports(now)).sort()).toEqual(['2026-11-25', '2026-11-26', '2026-11-27']);
    expect(await ensureDailyReports(now)).toEqual([]);
    expect(await DailyReport.exists({ day: '2026-11-28' })).toBeNull();
  });
});

describe('control center route', () => {
  const admin = { id: ADMIN_GITHUB_ID, login: 'the-admin' };
  const mockRateLimit = () =>
    server.use(
      http.get('https://api.github.com/rate_limit', () =>
        HttpResponse.json({ resources: { core: { limit: 5000, remaining: 4900, reset: Math.round(Date.now() / 1000) + 1800, used: 100 }, search: { limit: 30, remaining: 30, reset: 0, used: 0 }, graphql: { limit: 5000, remaining: 5000, reset: 0, used: 0 } } }),
      ),
    );

  it('gives the admin checks, today so far, the daily log, incidents and player totals', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    mockRateLimit();
    await DailyReport.create({ day: '2026-11-20', players: 1, newPlayers: 1, activePlayers: 1, searches: 2, searchesFailed: 0, prSyncs: 0, claims: 0, merges: 0, xpAwarded: 0, errorCount: 0, restarts: 1, downtimeMinutes: 0, expireAt: new Date('2027-12-01') });
    recordEvent({ kind: 'error', message: 'Something broke', source: 'GET /api/feed' });
    await eventsWhen({ kind: 'error' }, 1);

    const res = await adm.get('/api/admin/control?fresh=1');
    expect(res.status).toBe(200);
    const ids = res.body.checks.map((c: { id: string }) => c.id);
    expect(ids).toEqual(['server', 'database', 'github', 'searches', 'pr-sync', 'stability', 'config']);
    const gh = res.body.checks.find((c: { id: string }) => c.id === 'github');
    expect(gh).toMatchObject({ status: 'ok', headline: '4,900 / 5,000 calls left' });
    expect(res.body.checks.find((c: { id: string }) => c.id === 'stability').status).toBe('warn'); // one error today
    expect(res.body.overall).toBe('warn');
    expect(res.body.today.players).toBe(1);
    expect(res.body.history).toEqual([expect.objectContaining({ day: '2026-11-20', searches: 2 })]);
    expect(res.body.incidents[0]).toMatchObject({ kind: 'error', message: 'Something broke', source: 'GET /api/feed' });
    expect(res.body.players).toMatchObject({ total: 1, byPlan: { admin: 1 } });
    expect(JSON.stringify(res.body)).not.toMatch(/test-session-secret|test-client-secret/);
  });

  it('reuses its data unless asked to refresh, and not more than once every 10 seconds', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    mockRateLimit();
    const first = await adm.get('/api/admin/control');
    expect(first.body.cached).toBe(false);
    expect((await adm.get('/api/admin/control')).body).toMatchObject({ cached: true, generatedAt: first.body.generatedAt });
    expect((await adm.get('/api/admin/control?fresh=1')).body.cached).toBe(true); // too soon
  });

  it('still answers when GitHub is unreachable (that check goes red)', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    server.use(http.get('https://api.github.com/rate_limit', () => HttpResponse.json({ message: 'down' }, { status: 503 })));
    const res = await adm.get('/api/admin/control?fresh=1');
    expect(res.status).toBe(200);
    expect(res.body.checks.find((c: { id: string }) => c.id === 'github').status).toBe('down');
    expect(res.body.overall).toBe('down');
  });

  it('is admin-only', async () => {
    const { app } = testApp();
    const alice = await signIn(app, server, { id: 101, login: 'alice' });
    expect((await alice.get('/api/admin/control')).status).toBe(403);
  });

  it('lists merges, open claims and sync state per player', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    await signIn(app, server, { id: 101, login: 'alice' });
    const alice = (await User.findOne({ login: 'alice' }))!;
    await PullRequest.create({ userId: alice._id, repoFullName: 'x/y', number: 1, url: 'u', title: 't', state: 'MERGED' });
    await Claim.create([claimDoc(alice._id, 'PR_OPEN'), claimDoc(alice._id, 'MERGED')]);
    const row = (await adm.get('/api/admin/users')).body.users.find((u: { login: string }) => u.login === 'alice');
    expect(row).toMatchObject({ merges: 1, githubAccessOk: true, lastPrSyncAt: null });
    expect(row.openClaims).toBe(1); // the merged claim isn't open
  });
});
