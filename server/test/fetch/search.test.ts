import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type request from 'supertest';
import { setupServer } from 'msw/node';
import { FetchCache } from '../../src/models/FetchCache.js';
import { Issue } from '../../src/models/Issue.js';
import { Repo } from '../../src/models/Repo.js';
import { UsageCounter } from '../../src/models/UsageCounter.js';
import { User } from '../../src/models/User.js';
import { consume, usageToday } from '../../src/plans/quota.js';
import { resetOrphanedJobs } from '../../src/fetch/searchService.js';
import type { SearchService } from '../../src/fetch/searchService.js';
import { ADMIN_GITHUB_ID, ORIGIN, mockGitHubSignIn, onUnhandled, signIn, startDb, testApp } from '../helpers.js';
import { fakeGitHub, makeIssues, makeRepos, type FakeGitHubOptions } from '../fixtures/fakeGitHub.js';
import type { CacheConfig } from '../../src/config/index.js';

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
  await Promise.all([User.deleteMany({}), Repo.deleteMany({}), Issue.deleteMany({}), FetchCache.deleteMany({}), UsageCounter.deleteMany({})]);
});

const alice = { id: 101, login: 'alice' };
const bob = { id: 202, login: 'bob' };
const admin = { id: ADMIN_GITHUB_ID, login: 'the-admin' };

const javaRepos = makeRepos('Java', 6);
const pyRepos = makeRepos('Python', 4);
const baseData = (): FakeGitHubOptions => ({ repos: [...javaRepos, ...pyRepos], issues: makeIssues([...javaRepos, ...pyRepos]) });

/** Builds an app + fake GitHub, signs `who` in, and returns helpers. */
async function setup(opts: { data?: FakeGitHubOptions; cache?: Partial<CacheConfig>; users?: (typeof alice)[] } = {}) {
  const gh = fakeGitHub(opts.data ?? baseData());
  const { app } = testApp({}, undefined, { cacheConfig: opts.cache });
  const agents: request.Agent[] = [];
  for (const u of opts.users ?? [alice]) agents.push(await signIn(app, server, u));
  server.use(...gh.handlers); // after sign-in mocks, so both are active
  for (const u of opts.users ?? [alice]) mockGitHubSignIn(server, u); // keep sign-in mocks (resetHandlers-safe)
  const service = app.locals.searchService as SearchService;
  currentService = service;
  return { app, gh, agents, agent: agents[0], service };
}

const search = (agent: request.Agent, body: object) => agent.post('/api/search').set('Origin', ORIGIN).send(body);

// Polls the service directly (polling over HTTP would hit the app's own per-minute rate limit).
let currentService: SearchService;
async function waitFor(_agent: request.Agent, key: string, done = ['DONE', 'FAILED'], timeoutMs = 8000) {
  const start = Date.now();
  for (;;) {
    const status = JSON.parse(JSON.stringify(await currentService.status(key)));
    if (done.includes(status.status)) return status;
    if (Date.now() - start > timeoutMs) throw new Error(`timed out waiting; last status ${JSON.stringify(status)}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

async function idle(service: SearchService) {
  while (service.runner.active > 0 || service.runner.queued > 0) await new Promise((r) => setTimeout(r, 20));
}

/** The feed is level-gated; these make it return every stored issue (L7 user + all view filters off). */
const SHOW_ALL = 'showEasier=true&showLowHealth=true&unassignedNoPr=false&sort=newest&dir=desc&size=50'; // newest first (ascending is the default)
const seeEverything = () => User.updateOne({ githubId: 101 }, { $set: { level: 7 } });

const usage = async (githubId = 101) => (await usageToday((await User.findOne({ githubId }))!._id)).freshFetches;

describe('POST /api/search', () => {
  it('fetches Java repos and issues, stores them classified, and ends DONE', async () => {
    const { agent, gh } = await setup();
    const res = await search(agent, { languages: ['Java'], minStars: 100 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'PENDING', searchKey: 'lang=java|minStars=100|topics=', hasResults: false });
    expect(res.body.quota).toMatchObject({ used: 1, limit: 10 });

    const done = await waitFor(agent, res.body.searchKey);
    expect(done).toMatchObject({ status: 'DONE', hasResults: true, counts: { repos: 6, issues: 18 } });
    expect(done.durationMs).toBeGreaterThanOrEqual(0); // how long it took, shown subtly with the results
    const cache = await FetchCache.findOne({ searchKey: res.body.searchKey }).lean();
    expect(cache!.progress).toMatchObject({ reposSeen: 6 });
    expect(cache!.progress!.reposOnGitHub).toBeGreaterThanOrEqual(cache!.progress!.reposSeen!); // never fewer on GitHub than we read
    expect(cache!.progress!.reposSeen).toBeGreaterThanOrEqual(done.counts.repos); // never kept more than we read

    expect(await Repo.countDocuments()).toBe(6);
    const repo = await Repo.findOne({ fullName: 'java-org/lib0' }).lean();
    expect(repo).toMatchObject({ mergeRate: 0.5, medianReplyHours: 7, hasContributing: true, hasCoc: true, hasCi: true, aiPolicy: 'NONE', contributorsCount: 42 });
    expect(repo!.health).toBeGreaterThan(50);

    const issues = await Issue.find().lean();
    expect(issues).toHaveLength(18); // the PR in the search results was skipped
    for (const i of issues) {
      expect(i.level).toBeGreaterThanOrEqual(1);
      expect(i.basePoints).toBeGreaterThan(0);
      expect(i.repo?.fullName).toMatch(/^java-org\//);
      expect(i.repo?.health).toBe(repo!.health);
    }
    expect(issues.find((i) => i.number === 1)?.labels).toEqual(expect.arrayContaining(['good-first-issue']));
    expect(issues.filter((i) => i.claimComments === 1)).toHaveLength(6); // issue #2 of every repo
    expect(gh.hits.searchRepos).toBe(2); // good-first-issues + help-wanted-issues
    expect(gh.hits.searchIssues).toBe(1); // 6 repos fit in one query; plenty of issues, so no labelled widening
  });

  it('widens with a labelled language search when the main pass finds fewer than 5 issues', async () => {
    const visible = makeRepos('Java', 1);
    const hidden = makeRepos('Java', 3, 900).map((r) => ({ ...r, owner: 'hidden-org' }));
    const issues = hidden.map((r, i) => ({ repo: `${r.owner}/${r.name}`, number: i + 1, title: 'Slow query', labels: ['performance'] }));
    const { agent, gh } = await setup({ data: { repos: visible, hiddenRepos: hidden, issues } });
    const res = await search(agent, { languages: ['Java'], minStars: 100 });
    const done = await waitFor(agent, res.body.searchKey);
    expect(done.status).toBe('DONE');
    expect(gh.hits.searchIssues).toBe(2); // main pass (nothing) + labelled widening
    expect((await Repo.find().lean()).map((r) => r.fullName).sort()).toEqual(expect.arrayContaining(hidden.map((r) => `${r.owner}/${r.name}`)));
    const stored = await Issue.find().lean();
    expect(stored).toHaveLength(3);
    expect(stored.every((i) => i.labels.includes('performance'))).toBe(true);
  });

  it('shows early results while repo details are still loading', async () => {
    let release!: () => void;
    const detailsGate = new Promise<void>((r) => (release = r));
    const { agent } = await setup({ data: { ...baseData(), detailsGate } });
    const res = await search(agent, { languages: ['Java'], minStars: 100 });
    let early;
    for (let i = 0; i < 400 && !early?.hasResults; i++) {
      early = JSON.parse(JSON.stringify(await currentService.status(res.body.searchKey)));
      await new Promise((r) => setTimeout(r, 20));
    }
    // Early results are published at the end of the issues step, just before details start
    expect(early).toMatchObject({ status: 'RUNNING', hasResults: true });
    expect(['issues', 'details']).toContain(early.step);
    await seeEverything();
    const list = await agent.get(`/api/issues?searchKey=${encodeURIComponent(res.body.searchKey)}&${SHOW_ALL}`);
    expect(list.body.total).toBe(18);
    expect(list.body.issues[0].level).toBeGreaterThanOrEqual(1); // already classified
    expect(list.body.issues[0].repo.health).toBeNull(); // not known yet
    release();
    const done = await waitFor(agent, res.body.searchKey);
    expect(done.status).toBe('DONE');
    const after = await agent.get(`/api/issues?searchKey=${encodeURIComponent(res.body.searchKey)}&${SHOW_ALL}`);
    expect(after.body.issues[0].repo.health).toBeGreaterThan(0);
  });

  it('uses the signed-in user’s own GitHub token for every call', async () => {
    const { agent, gh } = await setup();
    const res = await search(agent, { languages: ['Java'], minStars: 100 });
    await waitFor(agent, res.body.searchKey);
    expect(gh.authHeaders.length).toBeGreaterThan(3);
    expect(new Set(gh.authHeaders)).toEqual(new Set(['token gho_alice_token']));
  });

  it('serves a repeat search from the shared cache with zero GitHub calls and no quota', async () => {
    const { agents, gh } = await setup({ users: [alice, bob] });
    const [a, b] = agents;
    const first = await search(a, { languages: ['Java'], minStars: 100 });
    await waitFor(a, first.body.searchKey);
    const calls = gh.total();

    const again = await search(b, { languages: ['java'], minStars: 100 }); // another user, different casing
    expect(again.body).toMatchObject({ status: 'DONE', hasResults: true });
    expect(gh.total()).toBe(calls);
    expect(await usage(202)).toBe(0);
  });

  it('the status says when running a search would be free (fresh cache) or cost one', async () => {
    const { agent } = await setup();
    const q = '/api/search/status?languages=Java&minStars=100';
    expect((await agent.get(q)).body).toMatchObject({ status: 'NONE', free: false });
    const first = await search(agent, { languages: ['Java'], minStars: 100 });
    await waitFor(agent, first.body.searchKey);
    expect((await agent.get(q)).body).toMatchObject({ status: 'DONE', free: true });
    await FetchCache.updateOne({ searchKey: first.body.searchKey }, { $set: { fetchedAt: new Date(Date.now() - 24 * 3600_000) } }); // older than the TTL
    expect((await agent.get(q)).body).toMatchObject({ status: 'DONE', free: false });
  });

  it('force: true refetches and costs one search', async () => {
    const { agent, gh } = await setup();
    const first = await search(agent, { languages: ['Java'], minStars: 100 });
    await waitFor(agent, first.body.searchKey);
    const calls = gh.total();
    const forced = await search(agent, { languages: ['Java'], minStars: 100, force: true });
    expect(forced.body.status).toBe('PENDING');
    expect(forced.body.hasResults).toBe(true); // old results stay visible meanwhile
    await waitFor(agent, forced.body.searchKey);
    expect(gh.total()).toBeGreaterThan(calls);
    expect(await usage()).toBe(2);
  });

  it('a GitHub rate limit ends the job FAILED with a clear message, without crashing', async () => {
    const { agent } = await setup({ data: { ...baseData(), rateLimitIssues: true } });
    const res = await search(agent, { languages: ['Java'], minStars: 100 });
    const done = await waitFor(agent, res.body.searchKey);
    expect(done.status).toBe('FAILED');
    expect(done.error).toMatch(/rate limit/i);
    expect((await agent.get('/api/me')).status).toBe(200); // server still fine
  });

  it('two concurrent identical searches start one job and charge once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { agent, gh } = await setup({ data: { ...baseData(), gate } });
    const [r1, r2] = await Promise.all([search(agent, { languages: ['Java'], minStars: 100 }), search(agent, { languages: ['Java'], minStars: 100 })]);
    expect([r1.body.status, r2.body.status].sort()).toEqual(expect.arrayContaining(['PENDING']));
    release();
    await waitFor(agent, r1.body.searchKey);
    expect(gh.hits.searchRepos).toBe(2); // not 4
    expect(await usage()).toBe(1);
  });

  it('joining a running search is free for other users', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { agents } = await setup({ data: { ...baseData(), gate }, users: [alice, bob] });
    const [a, b] = agents;
    const r1 = await search(a, { languages: ['Java'], minStars: 100 });
    const r2 = await search(b, { languages: ['Java'], minStars: 100 });
    expect(['PENDING', 'RUNNING']).toContain(r2.body.status);
    expect(await usage(202)).toBe(0);
    release();
    await waitFor(a, r1.body.searchKey);
  });

  it('retries a job whose heartbeat stopped, and startup marks orphaned jobs FAILED', async () => {
    const { agent } = await setup();
    const key = 'lang=java|minStars=100|topics=';
    await FetchCache.collection.insertOne({ searchKey: key, status: 'RUNNING', step: 'issues', repoIds: [], createdAt: new Date(), updatedAt: new Date(Date.now() - 60 * 60_000) });
    expect((await agent.get(`/api/search/${encodeURIComponent(key)}/status`)).body.status).toBe('FAILED'); // reported as dead
    const res = await search(agent, { languages: ['Java'], minStars: 100 });
    expect(res.body.status).toBe('PENDING');
    expect((await waitFor(agent, key)).status).toBe('DONE');

    await FetchCache.collection.insertOne({ searchKey: 'k2', status: 'PENDING', repoIds: [], createdAt: new Date(), updatedAt: new Date() });
    expect(await resetOrphanedJobs()).toBe(1);
    expect((await FetchCache.findOne({ searchKey: 'k2' }))?.status).toBe('FAILED');
  });

  it('removes issues that disappeared (closed, assigned or got a PR) on the next full fetch', async () => {
    const data = baseData();
    const { agent, gh } = await setup({ data });
    const first = await search(agent, { languages: ['Java'], minStars: 100 });
    await waitFor(agent, first.body.searchKey);
    expect(await Issue.countDocuments({ 'repo.fullName': 'java-org/lib0' })).toBe(3);
    gh.state.issues.find((i) => i.repo === 'java-org/lib0' && i.number === 1)!.state = 'closed';
    gh.state.issues.find((i) => i.repo === 'java-org/lib0' && i.number === 2)!.assigned = true;
    await search(agent, { languages: ['Java'], minStars: 100, force: true });
    await waitFor(agent, first.body.searchKey);
    expect(await Issue.countDocuments({ 'repo.fullName': 'java-org/lib0' })).toBe(1);
  });

  it('never deletes an issue someone has claimed, even when it disappears from GitHub search', async () => {
    const { agent, gh } = await setup();
    const first = await search(agent, { languages: ['Java'], minStars: 100 });
    await waitFor(agent, first.body.searchKey);
    await seeEverything();
    const target = await Issue.findOne({ 'repo.fullName': 'java-org/lib1', number: 1 });
    const claimed = await agent.post('/api/claims').set('Origin', ORIGIN).send({ issueId: String(target!._id), state: 'WATCHING' });
    expect(claimed.status).toBe(201);
    gh.state.issues.find((i) => i.repo === 'java-org/lib1' && i.number === 1)!.assigned = true; // e.g. assigned to the user
    await search(agent, { languages: ['Java'], minStars: 100, force: true });
    await waitFor(agent, first.body.searchKey);
    expect(await Issue.findById(target!._id)).not.toBeNull();
  });
});

describe('plans and quotas', () => {
  it('Free allows 2 languages per search; Admin allows more', async () => {
    const { agents } = await setup({ users: [alice, admin] });
    const [free, adm] = agents;
    const blocked = await search(free, { languages: ['Java', 'Python', 'Go'], minStars: 100 });
    expect(blocked.status).toBe(403);
    expect(blocked.body).toMatchObject({ code: 'PLAN_LIMIT', feature: 'maxLanguagesPerSearch', limit: 2 });
    const ok = await search(adm, { languages: ['Java', 'Python', 'Go'], minStars: 100 });
    expect(ok.status).toBe(200);
    await waitFor(adm, ok.body.searchKey);
  });

  it('out of quota: stale shared results if they exist, otherwise 429', async () => {
    const { agents, service } = await setup({ users: [alice, bob] });
    const [a, b] = agents;
    const first = await search(a, { languages: ['Java'], minStars: 100 });
    await waitFor(a, first.body.searchKey);
    await FetchCache.updateOne({ searchKey: first.body.searchKey }, { $set: { fetchedAt: new Date(Date.now() - 24 * 3600_000) } }); // make it stale

    const bobId = (await User.findOne({ githubId: 202 }))!._id;
    for (let i = 0; i < 10; i++) await consume(bobId, 'freshFetches', 10);

    const stale = await search(b, { languages: ['Java'], minStars: 100 });
    expect(stale.status).toBe(200);
    expect(stale.body).toMatchObject({ status: 'DONE', stale: true, hasResults: true, quota: { used: 10, limit: 10 } });

    const none = await search(b, { languages: ['Python'], minStars: 100 });
    expect(none.status).toBe(429);
    expect(none.body).toMatchObject({ code: 'QUOTA_EXCEEDED', feature: 'freshFetches', limit: 10, used: 10 });
    await idle(service);
  });

  it('20 concurrent searches with different keys by a Free user use exactly 10 fetches', async () => {
    const { agent, service } = await setup();
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => search(agent, { languages: ['Java'], minStars: 100 + i })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(10);
    expect(results.filter((r) => r.status === 429)).toHaveLength(10);
    expect(await usage()).toBe(10);
    await idle(service);
  });

  it('runs at most maxConcurrentFetchJobs at once; the rest wait as PENDING', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { agent, service } = await setup({ data: { ...baseData(), gate }, cache: { maxConcurrentFetchJobs: 1 } });
    const a = await search(agent, { languages: ['Java'], minStars: 100 });
    const b = await search(agent, { languages: ['Python'], minStars: 100 });
    await new Promise((r) => setTimeout(r, 50));
    expect(service.runner.active).toBe(1);
    expect(service.runner.queued).toBe(1);
    expect((await agent.get(`/api/search/${encodeURIComponent(b.body.searchKey)}/status`)).body).toMatchObject({ status: 'PENDING', step: 'queued' });
    release();
    expect((await waitFor(agent, a.body.searchKey)).status).toBe('DONE');
    expect((await waitFor(agent, b.body.searchKey)).status).toBe('DONE');
  });
});

describe('status, results and validation', () => {
  it('reports status by filters without starting anything', async () => {
    const { agent, gh } = await setup();
    const before = await agent.get('/api/search/status?languages=java&minStars=100');
    expect(before.body).toMatchObject({ status: 'NONE', hasResults: false });
    expect(gh.total()).toBe(0);
    const res = await search(agent, { languages: ['Java'], minStars: 100 });
    await waitFor(agent, res.body.searchKey);
    expect((await agent.get('/api/search/status?languages=Java&minStars=100')).body).toMatchObject({ status: 'DONE', hasResults: true });
  });

  it('lists the issues of a search, newest first, paginated', async () => {
    const { agent } = await setup();
    const res = await search(agent, { languages: ['Java'], minStars: 100 });
    await waitFor(agent, res.body.searchKey);
    await seeEverything();
    const list = await agent.get(`/api/issues?searchKey=${encodeURIComponent(res.body.searchKey)}&${SHOW_ALL}`);
    expect(list.body).toMatchObject({ total: 18, page: 1, size: 50 });
    expect(list.body.issues[0]).toMatchObject({ title: expect.any(String), level: expect.any(Number), tier: expect.any(String), repo: { fullName: expect.stringMatching(/^java-org/) } });
    const dates = list.body.issues.map((i: { createdAtGh: string }) => i.createdAtGh);
    expect([...dates].sort().reverse()).toEqual(dates);
    expect(JSON.stringify(list.body)).not.toMatch(/"body"/); // issue bodies stay on the server
  });

  it('rejects invalid searches and requires sign-in', async () => {
    const { agent, app } = await setup();
    expect((await search(agent, { languages: [], minStars: 10 })).status).toBe(400);
    expect((await search(agent, { languages: ['Java'], minStars: -1 })).status).toBe(400);
    const { default: supertest } = await import('supertest');
    expect((await supertest(app).post('/api/search').set('Origin', ORIGIN).send({ languages: ['Java'] })).status).toBe(401);
  });
});

describe('GET /api/issues/:id/recheck', () => {
  it('skips GitHub during the cooldown, then refreshes from GitHub', async () => {
    const { agent, gh } = await setup();
    const res = await search(agent, { languages: ['Java'], minStars: 100 });
    await waitFor(agent, res.body.searchKey);
    const issue = await Issue.findOne({ 'repo.fullName': 'java-org/lib0', number: 1 });

    const calls = gh.total();
    const cooled = await agent.get(`/api/issues/${issue!._id}/recheck`);
    expect(cooled.body.rechecked).toBe(false);
    expect(gh.total()).toBe(calls);

    await Issue.updateOne({ _id: issue!._id }, { $set: { lastCheckedAt: new Date(Date.now() - 3600_000) } });
    const target = gh.state.issues.find((i) => i.repo === 'java-org/lib0' && i.number === 1)!;
    target.assigned = true;
    target.openLinkedPrs = 2;
    const fresh = await agent.get(`/api/issues/${issue!._id}/recheck`);
    expect(fresh.body).toMatchObject({ rechecked: true, isAssigned: true, linkedPrAttempts: 2 });
  });

  it('removes an issue that no longer exists on GitHub', async () => {
    const { agent, gh } = await setup();
    const res = await search(agent, { languages: ['Java'], minStars: 100 });
    await waitFor(agent, res.body.searchKey);
    const issue = await Issue.findOne({ 'repo.fullName': 'java-org/lib0', number: 3 });
    await Issue.updateOne({ _id: issue!._id }, { $set: { lastCheckedAt: new Date(0) } });
    gh.state.issues = gh.state.issues.filter((i) => !(i.repo === 'java-org/lib0' && i.number === 3));
    const gone = await agent.get(`/api/issues/${issue!._id}/recheck`);
    expect(gone.status).toBe(404);
    expect(gone.body.code).toBe('GONE');
    expect(await Issue.findById(issue!._id)).toBeNull();
  });
});
