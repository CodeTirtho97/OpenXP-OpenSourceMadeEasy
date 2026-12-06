import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { PullRequest } from '../../src/models/PullRequest.js';
import { WatchedPr } from '../../src/models/WatchedPr.js';
import { User } from '../../src/models/User.js';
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
  await Promise.all([User.deleteMany({}), PullRequest.deleteMany({}), WatchedPr.deleteMany({})]);
});

const alice = { id: 101, login: 'alice' };

describe('settings extras', () => {
  it('the tutorial can be hidden and brought back', async () => {
    const { app } = testApp();
    const a = await signIn(app, server, alice);
    const hide = await a.patch('/api/me').set('Origin', ORIGIN).send({ onboardingDismissed: true });
    expect(hide.body.onboarding.dismissed).toBe(true);
    const show = await a.patch('/api/me').set('Origin', ORIGIN).send({ onboardingDismissed: false });
    expect(show.body.onboarding.dismissed).toBe(false);
  });

  it('saves frameworks/tools and kinds of work, and rejects unknown ones', async () => {
    const { app } = testApp();
    const a = await signIn(app, server, alice);
    const ok = await a.patch('/api/me').set('Origin', ORIGIN).send({ preferredTech: ['react', 'Dockerfile'], preferredWork: ['docs', 'tests'] });
    expect(ok.body).toMatchObject({ preferredTech: ['react', 'Dockerfile'], preferredWork: ['docs', 'tests'] });
    expect((await a.patch('/api/me').set('Origin', ORIGIN).send({ preferredTech: ['cobol-on-rails'] })).status).toBe(400);
    expect((await a.patch('/api/me').set('Origin', ORIGIN).send({ preferredWork: ['anything'] })).status).toBe(400);
  });

  it('counts other signed-in devices and signs them out, keeping this one', async () => {
    const { app } = testApp();
    const laptop = await signIn(app, server, alice);
    const phone = await signIn(app, server, alice);
    expect((await laptop.get('/api/me/sessions')).body).toEqual({ others: 1 });

    const res = await laptop.delete('/api/me/sessions/others').set('Origin', ORIGIN);
    expect(res.body).toEqual({ ended: 1 });
    expect((await laptop.get('/api/me')).status).toBe(200);
    expect((await phone.get('/api/me')).status).toBe(401);
    expect((await laptop.get('/api/me/sessions')).body).toEqual({ others: 0 });
  });

  it('exports everything stored about the user as a JSON download, without the token', async () => {
    const { app } = testApp();
    const a = await signIn(app, server, alice);
    await a.patch('/api/me').set('Origin', ORIGIN).send({ preferredLangs: ['Go'], weeklyGoal: 3 });
    const user = (await User.findOne({ login: 'alice' }))!;
    await PullRequest.create({ userId: user._id, repoFullName: 'x/y', number: 7, url: 'u', title: 'Fix it', state: 'MERGED', pointsAwarded: 40 });

    await WatchedPr.create({ userId: user._id, repoFullName: 'x/y', repoLower: 'x/y', number: 9, url: 'u', title: 'Watched one', state: 'OPEN', checkedAt: new Date() });

    const res = await a.get('/api/me/export');
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="openxp-alice-\d{4}-\d{2}-\d{2}\.json"/);
    const body = JSON.parse(res.text);
    expect(body.profile.login).toBe('alice');
    expect(body.settings).toMatchObject({ preferredLangs: ['Go'], weeklyGoal: 3, tutorialHidden: false });
    expect(body.pullRequests).toEqual([expect.objectContaining({ title: 'Fix it', pointsAwarded: 40 })]);
    expect(body.watchedPullRequests).toEqual([expect.objectContaining({ title: 'Watched one', state: 'OPEN' })]);
    expect(res.text).not.toMatch(/tokenEnc|gho_/);
  });

  it('needs a signed-in user and a same-origin request', async () => {
    const { app } = testApp();
    const a = await signIn(app, server, alice);
    expect((await a.delete('/api/me/sessions/others')).status).toBe(403); // no Origin header
  });
});
