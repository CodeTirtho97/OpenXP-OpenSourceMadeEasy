import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type request from 'supertest';
import { Types } from 'mongoose';
import { setupServer } from 'msw/node';
import { Claim } from '../../src/models/Claim.js';
import { FetchCache } from '../../src/models/FetchCache.js';
import { Issue } from '../../src/models/Issue.js';
import { User } from '../../src/models/User.js';
import { isClaimableLevel } from '../../src/tracker/claims.js';
import { ORIGIN, onUnhandled, signIn, startDb, testApp } from '../helpers.js';
import { issueDoc, type SeedIssue } from '../fixtures/seed.js';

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

let a: request.Agent;
let b: request.Agent;
beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Issue.deleteMany({}), Claim.deleteMany({}), FetchCache.deleteMany({})]);
  const { app } = testApp();
  a = await signIn(app, server, { id: 101, login: 'alice' });
  b = await signIn(app, server, { id: 202, login: 'bob' });
  await User.updateMany({}, { $set: { level: 3 } });
});

const seed = async (s: SeedIssue) => String((await Issue.create(issueDoc(s)))._id);
const claim = (agent: request.Agent, issueId: string, state?: string) => agent.post('/api/claims').set('Origin', ORIGIN).send({ issueId, ...(state ? { state } : {}) });
const move = (agent: request.Agent, id: string, state: string) => agent.patch(`/api/claims/${id}`).set('Origin', ORIGIN).send({ state });

describe('POST /api/claims', () => {
  it('claims an issue, locking its level, tier and points plus your level', async () => {
    const id = await seed({ level: 3, tier: 'MEDIUM', basePoints: 80, title: 'Fix the parser', repo: { fullName: 'acme/app', stars: 8000 } });
    const res = await claim(a, id);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ state: 'COMMENTED', locked: { level: 3, tier: 'MEDIUM', basePoints: 80, userLevel: 3 }, issue: { title: 'Fix the parser', repoFullName: 'acme/app' } });
  });

  it('Save keeps it as WATCHING', async () => {
    const id = await seed({ level: 3 });
    expect((await claim(a, id, 'WATCHING')).body.state).toBe('WATCHING');
  });

  it('keeps the locked points even if the issue is reclassified later', async () => {
    const id = await seed({ level: 3, tier: 'MEDIUM', basePoints: 80 });
    await claim(a, id);
    await Issue.updateOne({ _id: id }, { $set: { level: 6, tier: 'HARD', basePoints: 650 } });
    const list = (await a.get('/api/claims')).body;
    expect(list.claims[0].locked).toEqual({ level: 3, tier: 'MEDIUM', basePoints: 80, userLevel: 3 });
  });

  it.each<[string, SeedIssue, number, string]>([
    ['a closed issue', { level: 3, state: 'closed' }, 409, 'ISSUE_CLOSED'],
    ['an assigned issue', { level: 3, assigned: true }, 409, 'ISSUE_ASSIGNED'],
    ['a locked next-level issue', { level: 4, tier: 'EASY' }, 403, 'LOCKED'],
    ['an issue two levels up', { level: 5 }, 403, 'LOCKED'],
  ])('rejects %s', async (_name, s, status, code) => {
    const res = await claim(a, await seed(s));
    expect(res.status).toBe(status);
    expect(res.body.code).toBe(code);
    expect(await Claim.countDocuments()).toBe(0);
  });

  it('allows easier levels', async () => {
    expect((await claim(a, await seed({ level: 1 }))).status).toBe(201);
  });

  it('rejects unknown issues and duplicates', async () => {
    expect((await claim(a, 'not-an-id')).status).toBe(404);
    expect((await claim(a, String(new Types.ObjectId()))).status).toBe(404);
    const id = await seed({ level: 3 });
    const first = await claim(a, id);
    const again = await claim(a, id);
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ code: 'ALREADY_CLAIMED', claimId: first.body.id, state: 'COMMENTED' });
    expect((await claim(b, id)).status).toBe(201); // other users can still claim it
  });

  it('blocks cross-site requests', async () => {
    const id = await seed({ level: 3 });
    expect((await a.post('/api/claims').send({ issueId: id })).status).toBe(403);
  });
});

describe('isClaimableLevel', () => {
  it.each([
    [3, 3, 'HARD', true],
    [3, 1, 'EASY', true],
    [3, 4, 'EASY', false],
    [1, 2, 'EASY', true], // Level-1 users can take L2 EASY
    [1, 2, 'MEDIUM', false],
    [7, 7, 'HARD', true],
  ])('user L%i, issue L%i %s → %s', (user, level, tier, ok) => {
    expect(isClaimableLevel(user, level, tier)).toBe(ok);
  });
});

describe('plan limits', () => {
  it('Free users can actively work on 5 issues; saving (WATCHING) is unlimited', async () => {
    for (let i = 0; i < 5; i++) expect((await claim(a, await seed({ level: 3 }))).status).toBe(201);
    const sixth = await claim(a, await seed({ level: 3 }));
    expect(sixth.status).toBe(403);
    expect(sixth.body).toMatchObject({ code: 'PLAN_LIMIT', feature: 'maxActiveClaims', limit: 5 });
    const saved = await claim(a, await seed({ level: 3 }), 'WATCHING');
    expect(saved.status).toBe(201);
    expect((await move(a, saved.body.id, 'COMMENTED')).status).toBe(403); // still full
    const list = (await a.get('/api/claims')).body;
    expect(list).toMatchObject({ active: 5, limit: 5 });
  });

  it('Pro users have no active-claim limit', async () => {
    await User.updateOne({ githubId: 101 }, { $set: { plan: 'pro' } });
    for (let i = 0; i < 7; i++) expect((await claim(a, await seed({ level: 3 }))).status).toBe(201);
  });
});

describe('PATCH /api/claims/:id', () => {
  it('moves between Watching, Commented and Assigned and records the history', async () => {
    const id = (await claim(a, await seed({ level: 3 }), 'WATCHING')).body.id;
    expect((await move(a, id, 'COMMENTED')).body.state).toBe('COMMENTED');
    const res = await move(a, id, 'ASSIGNED');
    expect(res.body.state).toBe('ASSIGNED');
    expect(res.body.history.map((h: { state: string }) => h.state)).toEqual(['WATCHING', 'COMMENTED', 'ASSIGNED']);
    expect((await move(a, id, 'WATCHING')).body.state).toBe('WATCHING');
  });

  it('PR states are set automatically, never by hand', async () => {
    const id = (await claim(a, await seed({ level: 3 }))).body.id;
    expect((await move(a, id, 'MERGED')).body.code).toBe('INVALID_STATE');
    await Claim.updateOne({ _id: id }, { $set: { state: 'PR_OPEN' } });
    expect((await move(a, id, 'WATCHING')).body.code).toBe('STATE_LOCKED');
    expect((await move(a, id, 'NOPE')).status).toBe(400);
  });
});

describe('isolation (plan §13.1)', () => {
  it("another user's claim is 404 on GET, PATCH and DELETE, and never listed", async () => {
    const id = (await claim(a, await seed({ level: 3 }))).body.id;
    expect((await b.get(`/api/claims/${id}`)).status).toBe(404);
    expect((await move(b, id, 'ASSIGNED')).status).toBe(404);
    expect((await b.delete(`/api/claims/${id}`).set('Origin', ORIGIN)).status).toBe(404);
    expect((await b.get('/api/claims')).body.claims).toEqual([]);
    expect((await a.get(`/api/claims/${id}`)).body.state).toBe('COMMENTED'); // untouched
  });
});

describe('GET /api/claims and DELETE', () => {
  it('lists claims with expected XP and the latest issue info', async () => {
    await User.updateOne({ githubId: 101 }, { $set: { level: 4 } });
    const id = await seed({ level: 3, basePoints: 80, assigned: false, repo: { stars: 8000, health: 90 } });
    await claim(a, id);
    await Issue.updateOne({ _id: id }, { $set: { linkedPrAttempts: 1 } });
    const [c] = (await a.get('/api/claims')).body.claims;
    expect(c).toMatchObject({ expectedPoints: Math.round(80 * 1.5 * 0.5), multiplier: 1.5, live: { linkedPrAttempts: 1, health: 90, state: 'open' } });
  });

  it('removes a claim', async () => {
    const id = (await claim(a, await seed({ level: 3 }))).body.id;
    expect((await a.delete(`/api/claims/${id}`).set('Origin', ORIGIN)).body).toEqual({ ok: true });
    expect((await a.get('/api/claims')).body.claims).toEqual([]);
  });

  it('keeps working from the snapshot when the issue was cleaned up', async () => {
    const issueId = await seed({ level: 3, title: 'Gone later' });
    await claim(a, issueId);
    await Issue.deleteOne({ _id: issueId });
    const [c] = (await a.get('/api/claims')).body.claims;
    expect(c).toMatchObject({ issue: { title: 'Gone later' }, live: null });
  });
});

describe('claims elsewhere in the app', () => {
  it('claimed and saved issues leave the feed unless showClaimed is on', async () => {
    const repoId = new Types.ObjectId();
    const KEY = 'lang=java|minStars=1|topics=';
    await FetchCache.create({ searchKey: KEY, status: 'DONE', fetchedAt: new Date(), repoIds: [repoId] });
    const claimedId = await seed({ level: 3, repoId, title: 'claimed' });
    const savedId = await seed({ level: 3, repoId, title: 'saved' });
    await seed({ level: 3, repoId, title: 'free' });
    await claim(a, claimedId);
    await claim(a, savedId, 'WATCHING');
    const feed = (q = '') => a.get(`/api/issues?searchKey=${encodeURIComponent(KEY)}${q}`).then((r) => r.body);
    expect((await feed()).issues.map((i: { title: string }) => i.title)).toEqual(['free']);
    const all = await feed('&showClaimed=true');
    expect(Object.fromEntries(all.issues.map((i: { title: string; claimState: string | null }) => [i.title, i.claimState]))).toEqual({ claimed: 'COMMENTED', saved: 'WATCHING', free: null });
    expect((await b.get(`/api/issues?searchKey=${encodeURIComponent(KEY)}`)).body.total).toBe(3); // only hidden for alice
  });

  it('suggestions never include issues you already track', async () => {
    const claimedId = await seed({ level: 3, title: 'mine', repo: { fullName: 'x/one', health: 99 } });
    await seed({ level: 3, title: 'other', repo: { fullName: 'x/two', health: 50 } });
    await claim(a, claimedId, 'WATCHING');
    expect((await a.get('/api/suggestions')).body.top3.map((i: { title: string }) => i.title)).toEqual(['other']);
  });

  it('deleting the account deletes its claims', async () => {
    await claim(a, await seed({ level: 3 }));
    await a.delete('/api/me').set('Origin', ORIGIN).send({ confirm: 'alice' });
    expect(await Claim.countDocuments()).toBe(0);
  });
});
