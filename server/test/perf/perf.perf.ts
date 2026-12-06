// Performance and stress tests for the Watchlist (and the feed it shares with search). Run: npm run perf
// Numbers are written to test/perf/results.json. GitHub is faked (no network delay), so what matters here is
// (a) how many GitHub calls a refresh makes, (b) how fast OUR code and database are, (c) that nothing breaks under load.
import { writeFileSync } from 'node:fs';
import { Types } from 'mongoose';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getFeed } from '../../src/feed/feed.js';
import { feedParamsSchema } from '../../src/feed/feedQuery.js';
import type { SearchService } from '../../src/fetch/searchService.js';
import { FetchCache } from '../../src/models/FetchCache.js';
import { Issue } from '../../src/models/Issue.js';
import { Repo } from '../../src/models/Repo.js';
import { UsageCounter } from '../../src/models/UsageCounter.js';
import { User } from '../../src/models/User.js';
import { encryptToken } from '../../src/auth/tokenCrypto.js';
import { ORIGIN, mockGitHubSignIn, onUnhandled, signIn, startDb, testApp, testConfig } from '../helpers.js';
import { fakeGitHub, makeIssues, makeRepos } from '../fixtures/fakeGitHub.js';

const server = setupServer();
let stopDb: () => Promise<void>;
const results: Record<string, unknown> = { ranAt: new Date().toISOString(), node: process.version };
beforeAll(async () => {
  server.listen({ onUnhandledRequest: onUnhandled });
  stopDb = await startDb();
});
afterAll(async () => {
  writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(results, null, 2));
  server.close();
  await stopDb();
});

const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))];
const stats = (xs: number[]) => ({ runs: xs.length, p50Ms: +pct(xs, 50).toFixed(1), p95Ms: +pct(xs, 95).toFixed(1), maxMs: +Math.max(...xs).toFixed(1) });
const idle = async (s: SearchService) => {
  while (s.runner.active > 0 || s.runner.queued > 0) await new Promise((r) => setTimeout(r, 5));
};
const post = (a: { post(u: string): { set(k: string, v: string): { send(b: object): PromiseLike<{ status: number; body: any }> } } }, path: string, body: object = {}) => a.post(path).set('Origin', ORIGIN).send(body); // eslint-disable-line @typescript-eslint/no-explicit-any

describe('feed speed with a lot of stored issues', () => {
  it('serves a watchlist (20 repos) and a language search (50 repos) quickly, alone and 50 at once', async () => {
    await Promise.all([Issue.deleteMany({}), Repo.deleteMany({}), FetchCache.deleteMany({})]);
    // 2,000 repos x 50 issues = 100,000 issues stored (far more than one search ever reads)
    const repoIds = Array.from({ length: 2000 }, () => new Types.ObjectId());
    const now = Date.now();
    const docs = repoIds.flatMap((repoId, r) =>
      Array.from({ length: 50 }, (_, n) => ({
        nodeId: `I_${r}_${n}`,
        repoId,
        number: n + 1,
        title: `Issue ${n} of repo ${r}`,
        url: `https://github.com/o/r${r}/issues/${n + 1}`,
        rawLabels: ['good first issue'],
        labels: ['good-first-issue'],
        level: 1 + ((r + n) % 4),
        tier: 'EASY' as const,
        basePoints: 20,
        createdAtGh: new Date(now - ((r * 50 + n) % 400) * 3_600_000),
        lastCheckedAt: new Date(),
        repo: { fullName: `o/r${r}`, stars: 100 + r, health: 40 + (r % 60), primaryLanguage: 'Java', pushedAt: new Date() },
      })),
    );
    const seedStart = performance.now();
    for (let i = 0; i < docs.length; i += 10_000) await Issue.insertMany(docs.slice(i, i + 10_000), { ordered: false });
    await Issue.syncIndexes();
    const seedMs = performance.now() - seedStart;
    await FetchCache.insertMany([
      { searchKey: 'watch|perf', status: 'DONE', repoIds: repoIds.slice(0, 20), fetchedAt: new Date() },
      { searchKey: 'lang=java|perf', status: 'DONE', repoIds: repoIds.slice(100, 150), fetchedAt: new Date() },
    ]);

    const user = { _id: new Types.ObjectId(), level: 3, preferredLangs: ['Java'] };
    const run = (searchKey: string, sort: string) => getFeed(feedParamsSchema.parse({ searchKey, minHealth: '0', sort, dir: 'desc', size: '20' }), user, 'pro');
    const out: Record<string, unknown> = { storedIssues: docs.length, seedMs: Math.round(seedMs) };
    for (const [label, key] of [['watchlist20', 'watch|perf'], ['search50', 'lang=java|perf']] as const)
      for (const sort of ['newest', 'recommended']) {
        await run(key, sort); // warm up
        const times: number[] = [];
        for (let i = 0; i < 100; i++) {
          const t = performance.now();
          await run(key, sort);
          times.push(performance.now() - t);
        }
        out[`${label}:${sort}`] = stats(times);
      }
    // 50 players loading their feed at the same moment
    const t = performance.now();
    const each = await Promise.all(Array.from({ length: 50 }, async () => { const s = performance.now(); await run('watch|perf', 'recommended'); return performance.now() - s; }));
    out['watchlist20:50-at-once'] = { ...stats(each), wallMs: +(performance.now() - t).toFixed(1) };
    results.feed = out;
    console.info('FEED', JSON.stringify(out, null, 1));
    expect(pct(each, 95)).toBeLessThan(2000); // generous: a regression to a full scan would blow far past this
  });
});

describe('refresh cost by watchlist size', () => {
  it('counts GitHub calls and time for 1, 5, 10 and 20 watched repos', async () => {
    const rows: Record<string, unknown>[] = [];
    for (const n of [1, 5, 10, 20]) {
      await Promise.all([User.deleteMany({}), Repo.deleteMany({}), Issue.deleteMany({}), FetchCache.deleteMany({}), UsageCounter.deleteMany({})]);
      const repos = makeRepos('Java', 20);
      const gh = fakeGitHub({ repos, issues: makeIssues(repos, 30) });
      const { app } = testApp();
      const agent = await signIn(app, server, { id: 5, login: 'solo' });
      server.use(...gh.handlers);
      mockGitHubSignIn(server, { id: 5, login: 'solo' });
      await User.updateOne({ githubId: 5 }, { $set: { plan: 'pro' } });
      for (const r of repos.slice(0, n)) await post(agent, '/api/watch', { repo: `${r.owner}/${r.name}` });
      const before = { ...gh.hits };
      const t = performance.now();
      const res = await post(agent, '/api/watch/refresh');
      await idle(app.locals.searchService as SearchService);
      const ms = performance.now() - t;
      const calls = { repoSearch: gh.hits.searchRepos - before.searchRepos, issueSearch: gh.hits.searchIssues - before.searchIssues, graphql: gh.hits.graphql - before.graphql, other: gh.hits.rest - before.rest };
      const done = await (app.locals.searchService as SearchService).status(res.body.searchKey);
      rows.push({ watched: n, ms: Math.round(ms), issues: done.counts?.issues, ...calls, totalCalls: Object.values(calls).reduce((a, b) => a + b, 0) });
      expect(done.status).toBe('DONE');
      expect(calls.repoSearch).toBe(0); // named repos are never searched for
    }
    results.refreshBySize = rows;
    console.info('REFRESH', JSON.stringify(rows));
  });
});

describe('many players refreshing at once', () => {
  it('30 Pro players, 10 repos each from a shared pool of 25, all refresh together', async () => {
    await Promise.all([User.deleteMany({}), Repo.deleteMany({}), Issue.deleteMany({}), FetchCache.deleteMany({}), UsageCounter.deleteMany({})]);
    const repos = makeRepos('Java', 25);
    const gh = fakeGitHub({ repos, issues: makeIssues(repos, 40) });
    const { app } = testApp();
    const service = app.locals.searchService as SearchService;
    server.use(...gh.handlers);
    // Players are created straight in the database (the sign-in endpoint is rate-limited to 20 requests a minute per IP)
    const players = await User.insertMany(
      Array.from({ length: 30 }, (_, i) => ({ githubId: 1000 + i, login: `p${i}`, plan: 'pro' as const, tokenEnc: encryptToken('fake-token', testConfig().tokenKey), watchedRepos: Array.from({ length: 10 }, (_, k) => { const r = repos[(i + k) % 25]; return `${r.owner}/${r.name}`; }) })),
    );

    const before = gh.total();
    let peakActive = 0;
    const sampler = setInterval(() => (peakActive = Math.max(peakActive, service.runner.active)), 2);
    const t = performance.now();
    const replies = await Promise.all(players.map((u) => service.search(u, 'pro', { languages: [], minStars: 0, topics: [] }, false, u.watchedRepos)));
    await idle(service);
    const wallMs = performance.now() - t;
    clearInterval(sampler);

    const statuses = await Promise.all(replies.map((r) => service.status(r.searchKey)));
    const done = statuses.filter((s) => s.status === 'DONE').length;
    console.info('NOTDONE', JSON.stringify(statuses.filter((s) => s.status !== 'DONE').map((s) => [s.status, s.error, s.step]).slice(0, 4)));
    const row = { players: 30, reposEach: 10, distinctRepos: 25, accepted: replies.length, done, wallMs: Math.round(wallMs), peakConcurrentJobs: peakActive, githubCalls: gh.total() - before, callsPerPlayer: +((gh.total() - before) / 30).toFixed(1) };
    results.manyPlayers = row;
    console.info('STRESS', JSON.stringify(row));
    expect(done).toBe(30);
    expect(peakActive).toBeLessThanOrEqual(3); // maxConcurrentFetchJobs
  });

  it('a double-click storm: 40 refreshes from one player start one job and cost one fresh search', async () => {
    await Promise.all([User.deleteMany({}), Repo.deleteMany({}), Issue.deleteMany({}), FetchCache.deleteMany({}), UsageCounter.deleteMany({})]);
    const repos = makeRepos('Java', 5);
    const gh = fakeGitHub({ repos, issues: makeIssues(repos, 10) });
    const { app } = testApp();
    const service = app.locals.searchService as SearchService;
    const agent = await signIn(app, server, { id: 77, login: 'clicky' });
    server.use(...gh.handlers);
    mockGitHubSignIn(server, { id: 77, login: 'clicky' });
    for (const r of repos) await post(agent, '/api/watch', { repo: `${r.owner}/${r.name}` }).catch(() => undefined);
    await User.updateOne({ githubId: 77 }, { $set: { plan: 'pro' } });
    for (const r of repos) await post(agent, '/api/watch', { repo: `${r.owner}/${r.name}` });
    const t = performance.now();
    const replies = await Promise.all(Array.from({ length: 40 }, () => post(agent, '/api/watch/refresh')));
    await idle(service);
    const used = (await UsageCounter.findOne({}).lean())?.counters?.freshFetches ?? 0;
    const row = { requests: 40, ok: replies.filter((r) => r.status === 200).length, freshSearchesUsed: used, wallMs: Math.round(performance.now() - t) };
    results.doubleClick = row;
    console.info('CLICKS', JSON.stringify(row));
    expect(row.ok).toBe(40);
    expect(used).toBe(1);
  });
});
