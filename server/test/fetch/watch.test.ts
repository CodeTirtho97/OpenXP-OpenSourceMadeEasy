import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type request from 'supertest';
import { setupServer } from 'msw/node';
import { FetchCache } from '../../src/models/FetchCache.js';
import { Issue } from '../../src/models/Issue.js';
import { Repo } from '../../src/models/Repo.js';
import { UsageCounter } from '../../src/models/UsageCounter.js';
import { User } from '../../src/models/User.js';
import { parseRepoName } from '../../src/routes/watch.js';
import type { SearchService } from '../../src/fetch/searchService.js';
import { ORIGIN, mockGitHubSignIn, onUnhandled, signIn, startDb, testApp } from '../helpers.js';
import { fakeGitHub, makeIssues, makeRepos } from '../fixtures/fakeGitHub.js';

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
const repos = makeRepos('Java', 5);
const name = (i: number) => `${repos[i].owner}/${repos[i].name}`;

async function setup() {
  const gh = fakeGitHub({ repos, issues: makeIssues(repos) });
  const { app } = testApp();
  const agent = await signIn(app, server, alice);
  server.use(...gh.handlers);
  mockGitHubSignIn(server, alice);
  return { gh, agent, app, service: app.locals.searchService as SearchService };
}
const post = (a: request.Agent, path: string, body: object = {}) => a.post(path).set('Origin', ORIGIN).send(body);
const del = (a: request.Agent, path: string) => a.delete(path).set('Origin', ORIGIN);
async function idle(service: SearchService) {
  while (service.runner.active > 0 || service.runner.queued > 0) await new Promise((r) => setTimeout(r, 20));
}

describe('parseRepoName', () => {
  it.each([
    ['open-telemetry/opentelemetry-python', 'open-telemetry/opentelemetry-python'],
    ['https://github.com/open-telemetry/opentelemetry-python', 'open-telemetry/opentelemetry-python'],
    ['github.com/a/b/issues/3', 'a/b'],
    ['https://github.com/a/b.git', 'a/b'],
  ])('reads %s', (input, out) => expect(parseRepoName(input)).toBe(out));
  it.each(['nonsense', '', 'a/'])('rejects %j', (input) => expect(parseRepoName(input)).toBeNull());
});

describe('/api/watch', () => {
  it('watches a repo, rejects duplicates quietly, and unwatches', async () => {
    const { agent } = await setup();
    const res = await post(agent, '/api/watch', { repo: `https://github.com/${name(0)}` });
    expect(res.status).toBe(200);
    expect(res.body.repos).toEqual([name(0)]);
    expect(res.body.limit).toBe(3);
    expect((await post(agent, '/api/watch', { repo: name(0).toUpperCase() })).body.repos).toHaveLength(1);
    expect((await del(agent, `/api/watch/${name(0)}`)).body.repos).toEqual([]);
  });

  it('answers 404 for a repo GitHub does not have, 400 for bad input', async () => {
    const { agent } = await setup();
    expect((await post(agent, '/api/watch', { repo: 'nobody/nothing' })).status).toBe(404);
    expect((await post(agent, '/api/watch', { repo: 'not a repo' })).status).toBe(400);
  });

  it('stops a Free player at 3 watched repos', async () => {
    const { agent } = await setup();
    for (let i = 0; i < 3; i++) expect((await post(agent, '/api/watch', { repo: name(i) })).status).toBe(200);
    const res = await post(agent, '/api/watch', { repo: name(3) });
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'PLAN_LIMIT', feature: 'maxWatchedRepos', limit: 3, requiredPlan: 'pro' });
  });

  it('refuses to refresh an empty list', async () => {
    const { agent } = await setup();
    expect((await post(agent, '/api/watch/refresh')).status).toBe(400);
  });

  it('fetches only the watched repos (no repo search), with every open issue, and serves them in the feed', async () => {
    const { agent, gh, service } = await setup();
    await post(agent, '/api/watch', { repo: name(0) });
    await post(agent, '/api/watch', { repo: name(1) });
    const res = await post(agent, '/api/watch/refresh');
    expect(res.status).toBe(200);
    await idle(service);
    const done = await service.status(res.body.searchKey);
    expect(done).toMatchObject({ status: 'DONE', counts: { repos: 2, issues: 6 } });
    expect(gh.hits.searchRepos).toBe(0); // the repos are named, so nothing is searched for
    expect((await Repo.find().lean()).map((r) => r.fullName).sort()).toEqual([name(0), name(1)]);

    await User.updateOne({ githubId: 101 }, { $set: { level: 7 } });
    const feed = await agent.get(`/api/issues?searchKey=${encodeURIComponent(res.body.searchKey)}&minHealth=0&showEasier=true&unassignedNoPr=false&size=50`);
    expect(feed.status).toBe(200);
    expect(feed.body.total).toBe(6);
  });

  it('reuses a fresh fetch for free, refetches after the list changes, and drops an unwatched repo at once', async () => {
    const { agent, gh, service } = await setup();
    await post(agent, '/api/watch', { repo: name(0) });
    const first = await post(agent, '/api/watch/refresh');
    await idle(service);
    const callsAfterFirst = gh.total();
    expect((await post(agent, '/api/watch/refresh')).body.quota).toBeUndefined(); // still fresh: costs nothing, no GitHub calls
    expect(gh.total()).toBe(callsAfterFirst);

    await post(agent, '/api/watch', { repo: name(1) }); // the list changed: stale now
    expect((await post(agent, '/api/watch/refresh')).body.quota).toMatchObject({ used: 2 }); // stale: one fresh search
    await idle(service);
    expect((await service.status(first.body.searchKey)).counts).toMatchObject({ repos: 2 });

    await del(agent, `/api/watch/${name(1)}`);
    const cache = await FetchCache.findOne({ searchKey: first.body.searchKey }).lean();
    expect(cache!.repoIds).toHaveLength(1);
  });
});

describe('overlapping fetches', () => {
  it('two players watching the same repos can refresh at the same moment, and both finish', async () => {
    const { agent, app, service } = await setup();
    const bobUser = { id: 202, login: 'bob' };
    const bob = await signIn(app, server, bobUser);
    mockGitHubSignIn(server, bobUser);
    for (const a of [agent, bob]) for (let i = 0; i < 3; i++) await post(a, '/api/watch', { repo: name(i) });
    const [a, b] = await Promise.all([post(agent, '/api/watch/refresh'), post(bob, '/api/watch/refresh')]);
    expect(a.body.searchKey).not.toBe(b.body.searchKey); // each player's list is their own
    await idle(service);
    // Both fetches update the same three repos at once; neither may fail on the other's write
    expect((await service.status(a.body.searchKey)).status).toBe('DONE');
    expect((await service.status(b.body.searchKey)).status).toBe('DONE');
  });
});
