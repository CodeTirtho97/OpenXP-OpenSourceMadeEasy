import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { FetchCache } from '../../src/models/FetchCache.js';
import { Issue } from '../../src/models/Issue.js';
import { Repo } from '../../src/models/Repo.js';
import { UsageCounter } from '../../src/models/UsageCounter.js';
import { User } from '../../src/models/User.js';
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

// Regression: two different searches that read the same repos at the same time used to update those repos with
// save(), and one of them failed with a version conflict at the "details" step.
it('two searches that share repos can run at the same moment, and both finish', async () => {
  const repos = makeRepos('Java', 6);
  const gh = fakeGitHub({ repos, issues: makeIssues(repos) });
  const { app } = testApp();
  const alice = { id: 101, login: 'alice' };
  const bob = { id: 202, login: 'bob' };
  const a = await signIn(app, server, alice);
  const b = await signIn(app, server, bob);
  server.use(...gh.handlers);
  mockGitHubSignIn(server, alice);
  mockGitHubSignIn(server, bob);

  // Different filters, so different searches (and different jobs), but they read the same Java repos
  const [ra, rb] = await Promise.all([
    a.post('/api/search').set('Origin', ORIGIN).send({ languages: ['Java'], minStars: 100 }),
    b.post('/api/search').set('Origin', ORIGIN).send({ languages: ['Java'], minStars: 200 }),
  ]);
  expect(ra.body.searchKey).not.toBe(rb.body.searchKey);
  const service = app.locals.searchService as SearchService;
  while (service.runner.active > 0 || service.runner.queued > 0) await new Promise((r) => setTimeout(r, 20));
  expect((await service.status(ra.body.searchKey)).status).toBe('DONE');
  expect((await service.status(rb.body.searchKey)).status).toBe('DONE');
});
