import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type request from 'supertest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { PullRequest } from '../../src/models/PullRequest.js';
import { WatchedPr } from '../../src/models/WatchedPr.js';
import { User } from '../../src/models/User.js';
import { parsePrLink } from '../../src/routes/watch.js';
import { ORIGIN, onUnhandled, signIn, startDb, testApp } from '../helpers.js';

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
  await Promise.all([User.deleteMany({}), WatchedPr.deleteMany({}), PullRequest.deleteMany({})]);
});

const alice = { id: 101, login: 'alice' };
/** GitHub's answer for a pull request; `state` of the PR can be changed between calls through `prs`. */
const prs = new Map<string, Record<string, unknown>>();
let pullCalls = 0;
const pull = (repo: string, number: number, over: Record<string, unknown> = {}) => ({
  number,
  title: `PR ${number}`,
  state: 'open',
  draft: false,
  merged: false,
  merged_at: null,
  html_url: `https://github.com/${repo}/pull/${number}`,
  user: { login: 'carol' },
  comments: 2,
  review_comments: 1,
  changed_files: 4,
  updated_at: '2026-12-01T10:00:00Z',
  base: { repo: { full_name: repo } },
  ...over,
});
const give = (repo: string, number: number, over: Record<string, unknown> = {}) => prs.set(`${repo.toLowerCase()}#${number}`, pull(repo, number, over));

async function setup(plan: 'free' | 'pro' = 'free') {
  prs.clear();
  pullCalls = 0;
  const { app } = testApp();
  const agent = await signIn(app, server, alice);
  if (plan === 'pro') await User.updateOne({ githubId: 101 }, { $set: { plan: 'pro' } });
  server.use(
    http.get('https://api.github.com/repos/:owner/:repo/pulls/:number', ({ params }) => {
      pullCalls++;
      const hit = prs.get(`${params.owner}/${params.repo}#${params.number}`.toLowerCase());
      return hit ? HttpResponse.json(hit) : HttpResponse.json({ message: 'Not Found' }, { status: 404 });
    }),
  );
  return agent;
}
const post = (a: request.Agent, path: string, body: object = {}) => a.post(path).set('Origin', ORIGIN).send(body);
const link = (n: number, repo = 'acme/app') => `https://github.com/${repo}/pull/${n}`;

describe('parsePrLink', () => {
  it.each([
    ['https://github.com/open-telemetry/opentelemetry-python/pull/4321', 'open-telemetry', 'opentelemetry-python', 4321],
    ['github.com/a/b/pull/7/files', 'a', 'b', 7],
    ['https://github.com/a/b/pull/7#issuecomment-1', 'a', 'b', 7],
    ['a/b#12', 'a', 'b', 12],
  ])('reads %s', (input, owner, repo, number) => expect(parsePrLink(input)).toEqual({ owner, repo, number }));
  it.each(['https://github.com/a/b', 'https://github.com/a/b/issues/3', 'a/b', 'nonsense', ''])('rejects %j', (input) => expect(parsePrLink(input)).toBeNull());
});

describe('POST /api/watch', () => {
  it('adds a pull request from its link and stores what GitHub says', async () => {
    const a = await setup();
    give('acme/app', 5);
    const res = await post(a, '/api/watch', { link: link(5) });
    expect(res.status).toBe(200);
    expect(res.body.limit).toBe(5);
    expect(res.body.prs).toEqual([expect.objectContaining({ repoFullName: 'acme/app', number: 5, title: 'PR 5', state: 'OPEN', author: 'carol', comments: 3, changedFiles: 4 })]);
  });

  it.each([
    ['open', { state: 'open' }, 'OPEN'],
    ['draft', { state: 'open', draft: true }, 'DRAFT'],
    ['merged', { state: 'closed', merged: true, merged_at: '2026-12-02T00:00:00Z' }, 'MERGED'],
    ['closed without merging', { state: 'closed' }, 'CLOSED'],
  ])('knows a %s pull request', async (_name, over, state) => {
    const a = await setup();
    give('acme/app', 1, over);
    expect((await post(a, '/api/watch', { link: link(1) })).body.prs[0].state).toBe(state);
  });

  it('is idempotent: the same pull request (in any letter case) is not added twice and costs no GitHub call', async () => {
    const a = await setup();
    give('acme/app', 5);
    await post(a, '/api/watch', { link: link(5) });
    const before = pullCalls;
    const again = await post(a, '/api/watch', { link: link(5, 'ACME/App') });
    expect(again.body.prs).toHaveLength(1);
    expect(pullCalls).toBe(before);
  });

  it('refuses anything that is not a pull request link, and a pull request GitHub does not have', async () => {
    const a = await setup();
    for (const bad of ['https://github.com/acme/app', 'https://github.com/acme/app/issues/3', 'hello']) {
      const res = await post(a, '/api/watch', { link: bad });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/pull request link/);
    }
    expect((await post(a, '/api/watch', { link: link(404) })).status).toBe(404);
  });

  it('stops a Free player at 5 watched pull requests, and Pro at 30', async () => {
    const a = await setup();
    for (let n = 1; n <= 6; n++) give('acme/app', n);
    for (let n = 1; n <= 5; n++) expect((await post(a, '/api/watch', { link: link(n) })).status).toBe(200);
    const res = await post(a, '/api/watch', { link: link(6) });
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'PLAN_LIMIT', feature: 'maxWatchedPrs', limit: 5, requiredPlan: 'pro' });
    const pro = await setup('pro');
    expect((await pro.get('/api/watch')).body.limit).toBe(30);
  });

  it('needs a signed-in user and a same-origin request', async () => {
    const a = await setup();
    expect((await a.post('/api/watch').send({ link: link(1) })).status).toBe(403);
  });
});

describe('GET and DELETE /api/watch', () => {
  it('lists newest first and removes one, and nobody can remove an entry that is not theirs', async () => {
    const a = await setup();
    give('acme/app', 1);
    give('acme/app', 2);
    await post(a, '/api/watch', { link: link(1) });
    const two = await post(a, '/api/watch', { link: link(2) });
    expect(two.body.prs.map((p: { number: number }) => p.number)).toEqual([2, 1]);
    const id = two.body.prs[0].id;

    // Someone else's entry is out of reach, and a garbage id does nothing
    const bob = await User.create({ githubId: 202, login: 'bob' });
    const theirs = await WatchedPr.create({ userId: bob._id, repoFullName: 'acme/app', repoLower: 'acme/app', number: 1, url: 'u', title: 'bob', state: 'OPEN', checkedAt: new Date() });
    expect((await a.delete('/api/watch/not-an-id').set('Origin', ORIGIN)).body.prs).toHaveLength(2);
    await a.delete(`/api/watch/${theirs._id}`).set('Origin', ORIGIN);
    expect(await WatchedPr.countDocuments({ userId: bob._id })).toBe(1);
    const left = await a.delete(`/api/watch/${id}`).set('Origin', ORIGIN);
    expect(left.body.prs.map((p: { number: number }) => p.number)).toEqual([1]);
  });
});

describe('POST /api/watch/refresh', () => {
  it('re-checks pull requests whose last check is older than the cooldown, and picks up a merge', async () => {
    const a = await setup();
    give('acme/app', 5);
    await post(a, '/api/watch', { link: link(5) });
    await WatchedPr.updateMany({}, { $set: { checkedAt: new Date(Date.now() - 3_600_000) } }); // an hour ago
    give('acme/app', 5, { state: 'closed', merged: true, merged_at: '2026-12-03T00:00:00Z', title: 'PR 5 (final)' });

    const res = await post(a, '/api/watch/refresh');
    expect(res.body.checked).toBe(1);
    expect(res.body.prs[0]).toMatchObject({ state: 'MERGED', title: 'PR 5 (final)' });
  });

  it('skips pull requests checked a moment ago (no GitHub calls), unless forced', async () => {
    const a = await setup();
    give('acme/app', 5);
    await post(a, '/api/watch', { link: link(5) });
    const before = pullCalls;
    expect((await post(a, '/api/watch/refresh')).body.checked).toBe(0);
    expect(pullCalls).toBe(before);
    expect((await post(a, '/api/watch/refresh', { force: true })).body.checked).toBe(1);
    expect(pullCalls).toBe(before + 1);
  });

  it('marks a pull request GitHub no longer finds as unavailable, and keeps the others', async () => {
    const a = await setup();
    give('acme/app', 1);
    give('acme/app', 2);
    await post(a, '/api/watch', { link: link(1) });
    await post(a, '/api/watch', { link: link(2) });
    prs.delete('acme/app#1');
    const res = await post(a, '/api/watch/refresh', { force: true });
    const byNumber = Object.fromEntries(res.body.prs.map((p: { number: number; unavailable: boolean }) => [p.number, p.unavailable]));
    expect(byNumber).toEqual({ 1: true, 2: false });
  });

  it('answers a GitHub rate limit clearly instead of failing', async () => {
    const a = await setup();
    give('acme/app', 1);
    await post(a, '/api/watch', { link: link(1) });
    server.use(http.get('https://api.github.com/repos/:o/:r/pulls/:n', () => HttpResponse.json({ message: 'API rate limit exceeded' }, { status: 403, headers: { 'x-ratelimit-remaining': '0' } })));
    const res = await post(a, '/api/watch/refresh', { force: true });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('GITHUB_RATE_LIMIT');
  });
});

describe('refreshing many times at once', () => {
  it('ten simultaneous refreshes (double-clicks, two tabs) ask GitHub about each pull request only once', async () => {
    const a = await setup();
    for (let n = 1; n <= 3; n++) {
      give('acme/app', n);
      await post(a, '/api/watch', { link: link(n) });
    }
    await WatchedPr.updateMany({}, { $set: { checkedAt: new Date(Date.now() - 3_600_000) } });
    const before = pullCalls;
    const replies = await Promise.all(Array.from({ length: 10 }, () => post(a, '/api/watch/refresh')));
    expect(replies.every((r) => r.status === 200 && r.body.prs.length === 3)).toBe(true);
    expect(pullCalls - before).toBe(3);
  });
});

describe('a pull request the Tracker already follows', () => {
  const track = (state: 'OPEN' | 'MERGED' | 'CLOSED') =>
    User.findOne({ githubId: 101 }).then((u) =>
      PullRequest.create({ userId: u!._id, repoFullName: 'Acme/App', repoOwner: 'acme', number: 5, url: link(5), title: 'PR 5', state, mergedAt: state === 'MERGED' ? new Date() : undefined }),
    );

  it('is marked tracked and always shows the Tracker state, even when GitHub is ahead', async () => {
    const a = await setup();
    give('acme/app', 5); // GitHub says open
    await post(a, '/api/watch', { link: link(5) });
    expect((await a.get('/api/watch')).body.prs[0]).toMatchObject({ tracked: false, state: 'OPEN' });

    await track('MERGED'); // the Tracker has it merged
    const row = (await a.get('/api/watch')).body.prs[0];
    expect(row).toMatchObject({ tracked: true, state: 'MERGED' });
    expect(row.mergedAt).not.toBeNull();
  });

  it('is not re-checked on GitHub (the Tracker keeps it current)', async () => {
    const a = await setup();
    give('acme/app', 5);
    await post(a, '/api/watch', { link: link(5) });
    await track('OPEN');
    const before = pullCalls;
    const res = await post(a, '/api/watch/refresh', { force: true });
    expect(res.body.checked).toBe(0);
    expect(pullCalls).toBe(before);
    expect(res.body.prs[0].tracked).toBe(true);
  });
});
