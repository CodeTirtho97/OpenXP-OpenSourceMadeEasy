// Performance and stress tests for the feed and the Watchlist. Run: npm run perf
// Numbers are written to test/perf/results.json. GitHub is faked (no network delay), so what matters here is
// (a) how many GitHub calls a refresh makes, (b) how fast OUR code and database are, (c) that nothing breaks under load.
import { writeFileSync } from 'node:fs';
import { Types } from 'mongoose';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getFeed } from '../../src/feed/feed.js';
import { feedParamsSchema } from '../../src/feed/feedQuery.js';
import { FetchCache } from '../../src/models/FetchCache.js';
import { Issue } from '../../src/models/Issue.js';
import { Repo } from '../../src/models/Repo.js';
import { WatchedPr } from '../../src/models/WatchedPr.js';
import { http, HttpResponse } from 'msw';
import { User } from '../../src/models/User.js';
import { ORIGIN, onUnhandled, signIn, startDb, testApp } from '../helpers.js';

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
const post = (a: { post(u: string): { set(k: string, v: string): { send(b: object): PromiseLike<{ status: number; body: any }> } } }, path: string, body: object = {}) => a.post(path).set('Origin', ORIGIN).send(body); // eslint-disable-line @typescript-eslint/no-explicit-any

describe('feed speed with a lot of stored issues', () => {
  it('serves a 20-repo and a 50-repo search quickly, alone and 50 at once', async () => {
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
      { searchKey: 'lang=perf20', status: 'DONE', repoIds: repoIds.slice(0, 20), fetchedAt: new Date() },
      { searchKey: 'lang=java|perf', status: 'DONE', repoIds: repoIds.slice(100, 150), fetchedAt: new Date() },
    ]);

    const user = { _id: new Types.ObjectId(), level: 3, preferredLangs: ['Java'] };
    const run = (searchKey: string, sort: string) => getFeed(feedParamsSchema.parse({ searchKey, minHealth: '0', sort, dir: 'desc', size: '20' }), user, 'pro');
    const out: Record<string, unknown> = { storedIssues: docs.length, seedMs: Math.round(seedMs) };
    for (const [label, key] of [['search20', 'lang=perf20'], ['search50', 'lang=java|perf']] as const)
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
    const each = await Promise.all(Array.from({ length: 50 }, async () => { const s = performance.now(); await run('lang=perf20', 'recommended'); return performance.now() - s; }));
    out['search20:50-at-once'] = { ...stats(each), wallMs: +(performance.now() - t).toFixed(1) };
    results.feed = out;
    console.info('FEED', JSON.stringify(out, null, 1));
    expect(pct(each, 95)).toBeLessThan(2000); // generous: a regression to a full scan would blow far past this
  });
});

/** GitHub's answer for any pull request, counting every call. */
let pullCalls = 0;
const fakePulls = () =>
  http.get('https://api.github.com/repos/:owner/:repo/pulls/:number', ({ params }) => {
    pullCalls++;
    const repo = `${params.owner}/${params.repo}`;
    return HttpResponse.json({ number: Number(params.number), title: `PR ${params.number}`, state: 'open', draft: false, merged: false, merged_at: null, html_url: `https://github.com/${repo}/pull/${params.number}`, user: { login: 'carol' }, comments: 1, review_comments: 1, changed_files: 3, updated_at: new Date().toISOString(), base: { repo: { full_name: repo } } });
  });
const link = (i: number) => `https://github.com/org${i % 7}/repo${i % 11}/pull/${i}`;

describe('watchlist refresh by size', () => {
  it('adds and refreshes 5, 15 and 30 pull requests: time and GitHub calls', async () => {
    const rows: Record<string, unknown>[] = [];
    for (const n of [5, 15, 30]) {
      await Promise.all([User.deleteMany({}), WatchedPr.deleteMany({})]);
      const { app } = testApp();
      const agent = await signIn(app, server, { id: 5, login: 'solo' });
      server.use(fakePulls());
      await User.updateOne({ githubId: 5 }, { $set: { plan: 'pro' } });
      pullCalls = 0;
      const addStart = performance.now();
      for (let i = 1; i <= n; i++) await post(agent, '/api/watch', { link: link(i) });
      const addMs = performance.now() - addStart;
      const addCalls = pullCalls;
      pullCalls = 0;
      const t = performance.now();
      const res = await post(agent, '/api/watch/refresh', { force: true });
      const refreshMs = performance.now() - t;
      const t2 = performance.now();
      const again = await post(agent, '/api/watch/refresh'); // within the cooldown
      rows.push({ watched: n, addEachMs: +(addMs / n).toFixed(1), addCalls, refreshMs: Math.round(refreshMs), refreshCalls: pullCalls, checked: res.body.checked, repeatMs: +(performance.now() - t2).toFixed(1), repeatChecked: again.body.checked });
      expect(res.body.checked).toBe(n);
      expect(again.body.checked).toBe(0); // the cooldown made the second one free
    }
    results.refreshBySize = rows;
    console.info('REFRESH', JSON.stringify(rows));
  });
});

describe('many players at once', () => {
  it('27 Pro players with 30 watched pull requests each all refresh at the same moment', async () => {
    await Promise.all([User.deleteMany({}), WatchedPr.deleteMany({})]);
    server.use(fakePulls());
    // The sign-in endpoint allows 20 requests a minute per app, so players are spread over three app instances (one database)
    const players: Awaited<ReturnType<typeof signIn>>[] = [];
    for (let appN = 0; appN < 3; appN++) {
      const { app } = testApp();
      for (let i = 0; i < 9; i++) players.push(await signIn(app, server, { id: 1000 + appN * 9 + i, login: `p${appN}_${i}` }));
    }
    await User.updateMany({ githubId: { $gte: 1000 } }, { $set: { plan: 'pro' } });
    const setupStart = performance.now();
    await Promise.all(players.map(async (agent, pi) => { for (let i = 1; i <= 30; i++) await post(agent, '/api/watch', { link: link(pi * 100 + i) }); }));
    const setupMs = performance.now() - setupStart;
    pullCalls = 0;
    const t = performance.now();
    const replies = await Promise.all(players.map((agent) => post(agent, '/api/watch/refresh', { force: true })));
    const wallMs = performance.now() - t;
    const row = { players: players.length, watchedEach: 30, setupMs: Math.round(setupMs), refreshWallMs: Math.round(wallMs), ok: replies.filter((r) => r.status === 200 && r.body.checked === 30).length, githubCalls: pullCalls };
    results.manyPlayers = row;
    console.info('STRESS', JSON.stringify(row));
    expect(row.ok).toBe(players.length);
    expect(row.githubCalls).toBe(players.length * 30);
  });

  it('a double-click storm: 40 refreshes at once from one player ask GitHub about each pull request once', async () => {
    await Promise.all([User.deleteMany({}), WatchedPr.deleteMany({})]);
    const { app } = testApp();
    const agent = await signIn(app, server, { id: 77, login: 'clicky' });
    server.use(fakePulls());
    await User.updateOne({ githubId: 77 }, { $set: { plan: 'pro' } });
    for (let i = 1; i <= 10; i++) await post(agent, '/api/watch', { link: link(i) });
    await WatchedPr.updateMany({}, { $set: { checkedAt: new Date(Date.now() - 3_600_000) } }); // all stale
    pullCalls = 0;
    const t = performance.now();
    const replies = await Promise.all(Array.from({ length: 40 }, () => post(agent, '/api/watch/refresh')));
    const row = { requests: 40, ok: replies.filter((r) => r.status === 200).length, watched: 10, githubCalls: pullCalls, wallMs: Math.round(performance.now() - t) };
    results.doubleClick = row;
    console.info('CLICKS', JSON.stringify(row));
    expect(row.ok).toBe(40);
    expect(row.githubCalls).toBe(10);
  });
});
