import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { Claim } from '../src/models/Claim.js';
import { FetchCache } from '../src/models/FetchCache.js';
import { Issue } from '../src/models/Issue.js';
import { PullRequest } from '../src/models/PullRequest.js';
import { Repo } from '../src/models/Repo.js';
import { SystemEvent } from '../src/models/SystemEvent.js';
import { User } from '../src/models/User.js';
import { clearControlCache } from '../src/monitor/control.js';
import { ADMIN_GITHUB_ID, ORIGIN, onUnhandled, signIn, startDb, testApp } from './helpers.js';
import { issueDoc } from './fixtures/seed.js';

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
  clearControlCache();
  await Promise.all([User, Claim, FetchCache, Issue, PullRequest, Repo, SystemEvent].map((m) => (m as typeof User).deleteMany({})));
});

const admin = { id: ADMIN_GITHUB_ID, login: 'the-admin' };
const later = new Date('2030-01-01');
const event = (message: string) => ({ kind: 'error', at: new Date(), message, expireAt: later });
const search = (searchKey: string, status: string) => ({ searchKey, status, repoIds: [] });

/** Two repos with two issues each; a player tracks one issue in the first repo. */
async function seedCatalog() {
  const [kept, other] = await Repo.create([
    { nodeId: 'R1', fullName: 'acme/kept', owner: 'acme' },
    { nodeId: 'R2', fullName: 'acme/other', owner: 'acme' },
  ]);
  const issues = await Issue.create([issueDoc({ level: 1, repoId: kept._id }), issueDoc({ level: 1, repoId: kept._id }), issueDoc({ level: 1, repoId: other._id }), issueDoc({ level: 1, repoId: other._id })]);
  const player = await User.create({ githubId: 101, login: 'alice', tokenEnc: 'x' });
  await Claim.create({
    userId: player._id,
    issueId: issues[0]._id,
    state: 'COMMENTED',
    locked: { level: 1, tier: 'EASY', basePoints: 10, userLevel: 1 },
    issueRef: { title: 't', url: 'u', repoFullName: 'acme/kept', number: 1 },
  });
  await PullRequest.create({ userId: player._id, repoFullName: 'acme/other', number: 9, title: 'Fix', url: 'https://github.com/acme/other/pull/9', state: 'MERGED' });
  return { tracked: issues[0], kept, player };
}

describe('admin storage', () => {
  it('is for admins only', async () => {
    const { app } = testApp();
    const alice = await signIn(app, server, { id: 101, login: 'alice' });
    expect((await alice.get('/api/admin/storage')).status).toBe(403);
    expect((await alice.post('/api/admin/storage/clear').set('Origin', ORIGIN).send({ target: 'searches' })).status).toBe(403);
  });

  it('reports what is stored, including how many issues players track', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    await seedCatalog();
    await FetchCache.create([search('a', 'DONE'), search('b', 'FAILED')]);
    await SystemEvent.create([event('one'), event('two'), event('three')]);
    const res = await adm.get('/api/admin/storage');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ searches: 2, repos: 2, issues: 4, trackedIssues: 1, incidents: 3, runningSearches: 0, freeTierMb: 512 });
    expect(typeof res.body.usedMb).toBe('number');
  });

  it('clearing the search cache removes cached searches only', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    await seedCatalog();
    await FetchCache.create([search('a', 'DONE'), search('b', 'FAILED')]);
    const res = await adm.post('/api/admin/storage/clear').set('Origin', ORIGIN).send({ target: 'searches' });
    expect(res.status).toBe(200);
    expect(res.body.removed).toEqual({ searches: 2 });
    expect(res.body.storage).toMatchObject({ searches: 0, issues: 4, repos: 2 });
    expect(await FetchCache.countDocuments()).toBe(0);
    expect(await Issue.countDocuments()).toBe(4);
  });

  it('clearing repos and issues keeps tracked issues, their repos and all player data', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    const { tracked, kept } = await seedCatalog();
    await FetchCache.create(search('a', 'DONE'));
    const res = await adm.post('/api/admin/storage/clear').set('Origin', ORIGIN).send({ target: 'catalog' });
    expect(res.status).toBe(200);
    expect(res.body.removed).toEqual({ searches: 1, issues: 3, repos: 1 });
    expect((await Issue.find().lean()).map((i) => String(i._id))).toEqual([String(tracked._id)]);
    expect((await Repo.find().lean()).map((r) => String(r._id))).toEqual([String(kept._id)]);
    expect(await Claim.countDocuments()).toBe(1);
    expect(await PullRequest.countDocuments()).toBe(1);
    expect(await User.countDocuments()).toBe(2); // alice and the admin
  });

  it('refuses to clear searches or repos while a search is fetching, and changes nothing', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    await seedCatalog();
    await FetchCache.create([search('a', 'DONE'), search('b', 'RUNNING')]);
    for (const target of ['searches', 'catalog']) {
      const res = await adm.post('/api/admin/storage/clear').set('Origin', ORIGIN).send({ target });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('JOBS_RUNNING');
    }
    expect(await FetchCache.countDocuments()).toBe(2);
    expect(await Issue.countDocuments()).toBe(4);
  });

  it('clears the incident log (even while a search runs)', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    await SystemEvent.create([event('one'), event('two')]);
    await FetchCache.create(search('b', 'RUNNING'));
    const res = await adm.post('/api/admin/storage/clear').set('Origin', ORIGIN).send({ target: 'incidents' });
    expect(res.status).toBe(200);
    expect(res.body.removed).toEqual({ incidents: 2 });
    expect(await SystemEvent.countDocuments()).toBe(0);
  });

  it('rejects unknown targets and cross-site requests', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    expect((await adm.post('/api/admin/storage/clear').set('Origin', ORIGIN).send({ target: 'users' })).status).toBe(400);
    expect((await adm.post('/api/admin/storage/clear').set('Origin', 'https://evil.example').send({ target: 'searches' })).status).toBe(403);
  });
});
