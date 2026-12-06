import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { GITHUB_TOKEN_URL, GITHUB_USER_URL } from '../../src/auth/oauth.js';
import { decryptToken } from '../../src/auth/tokenCrypto.js';
import { PullRequest } from '../../src/models/PullRequest.js';
import { WatchedPr } from '../../src/models/WatchedPr.js';
import { UsageCounter } from '../../src/models/UsageCounter.js';
import { User } from '../../src/models/User.js';
import { consume } from '../../src/plans/quota.js';
import { ADMIN_GITHUB_ID, ORIGIN, mockGitHubSignIn, onUnhandled, signIn, startDb, testApp, testConfig } from '../helpers.js';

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
  await Promise.all([User.deleteMany({}), PullRequest.deleteMany({}), UsageCounter.deleteMany({})]);
});

const alice = { id: 101, login: 'alice' };
const bob = { id: 202, login: 'bob' };
const admin = { id: ADMIN_GITHUB_ID, login: 'the-admin' };
const sessionCookie = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('openxp.sid='))?.split(';')[0];

describe('GitHub sign-in', () => {
  it('redirects to GitHub with our client id, callback, read-only scope and a state', async () => {
    const { app } = testApp();
    const res = await request(app).get('/api/auth/login');
    expect(res.status).toBe(302);
    const url = new URL(res.headers.location);
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('test-client-id');
    expect(url.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/callback`);
    expect(url.searchParams.get('scope')).toBe('read:user');
    expect(url.searchParams.get('state')).toMatch(/^[0-9a-f]{32}$/);
  });

  it('creates the user, encrypts the token, and starts a session', async () => {
    const { app } = testApp();
    const agent = await signIn(app, server, alice);
    const me = await agent.get('/api/me');
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ login: 'alice', githubId: 101, plan: 'free', isAdmin: false, level: 1 });
    expect(me.body.progress).toMatchObject({ level: 1, nextLevel: 2 });
    expect(JSON.stringify(me.body)).not.toMatch(/tokenEnc|gho_/);

    const stored = await User.findOne({ githubId: 101 }).select('+tokenEnc').lean();
    expect(stored?.tokenEnc).toBeTruthy();
    expect(stored!.tokenEnc).not.toContain('gho_alice_token'); // never plaintext at rest
    expect(decryptToken(stored!.tokenEnc!, testConfig().tokenKey)).toBe('gho_alice_token');
    expect(stored?.lastLoginAt).toBeInstanceOf(Date);
  });

  it('issues a new session id after sign-in (no session fixation)', async () => {
    const { app } = testApp();
    mockGitHubSignIn(server, alice);
    const agent = request.agent(app);
    const login = await agent.get('/api/auth/login');
    const before = sessionCookie(login);
    const state = new URL(login.headers.location).searchParams.get('state');
    const cb = await agent.get(`/api/auth/callback?code=c&state=${state}`);
    const after = sessionCookie(cb);
    expect(before).toBeTruthy();
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
  });

  it('keeps an existing account (same GitHub id) and its progress on the next sign-in', async () => {
    await User.create({ githubId: 101, login: 'old-name', totalPoints: 150, level: 2 });
    const { app } = testApp();
    const agent = await signIn(app, server, alice);
    expect((await agent.get('/api/me')).body).toMatchObject({ login: 'alice', totalPoints: 150, level: 2 });
    expect(await User.countDocuments()).toBe(1);
  });

  it.each([
    ['a wrong state', (state: string) => `/api/auth/callback?code=c&state=${state}x`, 'state_mismatch'],
    ['a missing state', () => '/api/auth/callback?code=c', 'state_mismatch'],
    ['the user cancelling on GitHub', () => '/api/auth/callback?error=access_denied', 'access_denied'],
  ])('rejects %s', async (_name, url, code) => {
    const { app } = testApp();
    mockGitHubSignIn(server, alice);
    const agent = request.agent(app);
    const login = await agent.get('/api/auth/login');
    const state = new URL(login.headers.location).searchParams.get('state')!;
    const res = await agent.get(url(state));
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`/login?error=${code}`);
    expect((await agent.get('/api/me')).status).toBe(401);
  });

  it('cannot replay a state twice', async () => {
    const { app } = testApp();
    mockGitHubSignIn(server, alice);
    const agent = request.agent(app);
    const state = new URL((await agent.get('/api/auth/login')).headers.location).searchParams.get('state');
    expect((await agent.get(`/api/auth/callback?code=c&state=${state}`)).headers.location).toBe('/dashboard');
    expect((await agent.get(`/api/auth/callback?code=c&state=${state}`)).headers.location).toBe('/login?error=state_mismatch');
  });

  it('handles a failed token exchange without creating a user', async () => {
    const { app } = testApp();
    server.use(http.post(GITHUB_TOKEN_URL, () => HttpResponse.json({ error: 'bad_verification_code' })));
    const agent = request.agent(app);
    const state = new URL((await agent.get('/api/auth/login')).headers.location).searchParams.get('state');
    const res = await agent.get(`/api/auth/callback?code=c&state=${state}`);
    expect(res.headers.location).toBe('/login?error=oauth_failed');
    expect(await User.countDocuments()).toBe(0);
  });

  it('handles GitHub being unreachable', async () => {
    const { app } = testApp();
    server.use(http.post(GITHUB_TOKEN_URL, () => HttpResponse.error()));
    const agent = request.agent(app);
    const state = new URL((await agent.get('/api/auth/login')).headers.location).searchParams.get('state');
    expect((await agent.get(`/api/auth/callback?code=c&state=${state}`)).headers.location).toBe('/login?error=github_unreachable');
  });

  it('handles GitHub rejecting the token on /user', async () => {
    const { app } = testApp();
    server.use(
      http.post(GITHUB_TOKEN_URL, () => HttpResponse.json({ access_token: 'x' })),
      http.get(GITHUB_USER_URL, () => HttpResponse.json({ message: 'Bad credentials' }, { status: 401 })),
    );
    const agent = request.agent(app);
    const state = new URL((await agent.get('/api/auth/login')).headers.location).searchParams.get('state');
    expect((await agent.get(`/api/auth/callback?code=c&state=${state}`)).headers.location).toBe('/login?error=oauth_failed');
  });

  it('logs out', async () => {
    const { app } = testApp();
    const agent = await signIn(app, server, alice);
    expect((await agent.post('/api/auth/logout').set('Origin', ORIGIN)).body).toEqual({ ok: true });
    expect((await agent.get('/api/me')).status).toBe(401);
  });

  it('sets a Secure, HttpOnly, SameSite=Lax cookie in production behind a proxy', async () => {
    const { app } = testApp({ nodeEnv: 'production' });
    const res = await request(app).get('/api/auth/login').set('X-Forwarded-Proto', 'https');
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('openxp.sid='))!;
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
  });
});

describe('access control', () => {
  it('signed-out requests get 401 UNAUTHENTICATED', async () => {
    const { app } = testApp();
    for (const path of ['/api/me', '/api/plan', '/api/admin/users']) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    }
  });

  it('public routes still work signed out', async () => {
    const { app } = testApp();
    expect((await request(app).get('/api/health')).status).toBe(200);
    expect((await request(app).get('/api/config/levels')).status).toBe(200);
  });

  it('a revoked GitHub token ends the session with TOKEN_REVOKED', async () => {
    const { app } = testApp();
    const agent = await signIn(app, server, alice);
    await User.updateOne({ githubId: 101 }, { $set: { tokenInvalid: true } });
    const res = await agent.get('/api/me');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_REVOKED');
    expect((await agent.get('/api/me')).body.code).toBe('UNAUTHENTICATED'); // session destroyed
  });

  it('isolates users: each sees and changes only their own data', async () => {
    const { app } = testApp();
    const a = await signIn(app, server, alice);
    const b = await signIn(app, server, bob);
    expect((await a.get('/api/me')).body.login).toBe('alice');
    expect((await b.get('/api/me')).body.login).toBe('bob');
    await b.patch('/api/me').set('Origin', ORIGIN).send({ weeklyGoal: 7 });
    expect((await a.get('/api/me')).body.weeklyGoal).toBe(1);
    expect((await b.get('/api/me')).body.weeklyGoal).toBe(7);
  });

  it('blocks cross-site state-changing requests (CSRF)', async () => {
    const { app } = testApp();
    const agent = await signIn(app, server, alice);
    expect((await agent.patch('/api/me').send({ weeklyGoal: 3 })).status).toBe(403); // no Origin
    expect((await agent.patch('/api/me').set('Origin', 'https://evil.example').send({ weeklyGoal: 3 })).body.code).toBe('CSRF');
    expect((await agent.patch('/api/me').set('Referer', `${ORIGIN}/settings`).send({ weeklyGoal: 3 })).status).toBe(200);
    expect((await agent.patch('/api/me').set('Origin', ORIGIN).send({ weeklyGoal: 4 })).status).toBe(200);
  });

  it('rate-limits by plan: the 61st request in a minute from a signed-out client gets 429', async () => {
    const { app } = testApp();
    const statuses: number[] = [];
    for (let i = 0; i < 61; i++) statuses.push((await request(app).get('/api/config/levels')).status);
    expect(statuses.slice(0, 60).every((s) => s === 200)).toBe(true);
    expect(statuses[60]).toBe(429);
  });
});

describe('/api/me settings', () => {
  it('updates languages and weekly goal, and rejects anything else', async () => {
    const { app } = testApp();
    const agent = await signIn(app, server, alice);
    const ok = await agent.patch('/api/me').set('Origin', ORIGIN).send({ preferredLangs: ['Java', 'Python'], weeklyGoal: 2 });
    expect(ok.body).toMatchObject({ preferredLangs: ['Java', 'Python'], weeklyGoal: 2 });
    expect((await agent.patch('/api/me').set('Origin', ORIGIN).send({ weeklyGoal: -1 })).status).toBe(400);
    expect((await agent.patch('/api/me').set('Origin', ORIGIN).send({ totalPoints: 9999 })).status).toBe(400);
    expect((await agent.patch('/api/me').set('Origin', ORIGIN).send({ plan: 'pro' })).status).toBe(400);
    expect((await agent.get('/api/me')).body).toMatchObject({ totalPoints: 0, plan: 'free' });
  });
});

describe('plans and usage', () => {
  it('reports plan, limits and today’s usage', async () => {
    const { app } = testApp();
    const agent = await signIn(app, server, alice);
    const user = await User.findOne({ githubId: 101 });
    await consume(user!._id, 'freshFetches', 10);
    const res = await agent.get('/api/plan');
    expect(res.body.plan).toBe('free');
    expect(res.body.limits.freshFetchesPerDay).toBe(10);
    expect(res.body.usage).toEqual({ freshFetches: 1, prSyncs: 0, gsocRefreshes: 0 });
    expect(new Date(res.body.resetsAt).getUTCHours()).toBe(0);
  });

  it('ADMIN_GITHUB_IDS makes an account Admin with unlimited limits', async () => {
    const { app } = testApp();
    const agent = await signIn(app, server, admin);
    expect((await agent.get('/api/me')).body).toMatchObject({ plan: 'admin', isAdmin: true });
    expect((await agent.get('/api/plan')).body.limits.freshFetchesPerDay).toBeNull();
    expect((await User.findOne({ githubId: ADMIN_GITHUB_ID }))?.plan).toBe('free'); // never stored
  });
});

describe('admin tools', () => {
  it('lists users with their plan and usage', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    await signIn(app, server, alice);
    const res = await adm.get('/api/admin/users');
    expect(res.status).toBe(200);
    const logins = res.body.users.map((u: { login: string }) => u.login);
    expect(logins).toEqual(expect.arrayContaining(['alice', 'the-admin']));
    expect(res.body.users.find((u: { login: string }) => u.login === 'the-admin').plan).toBe('admin');
    expect(JSON.stringify(res.body)).not.toMatch(/tokenEnc/);
  });

  it('grants and revokes Pro, with optional expiry', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    const a = await signIn(app, server, alice);
    const grant = (body: object) => adm.post('/api/admin/users/101/plan').set('Origin', ORIGIN).send(body);

    expect((await grant({ plan: 'pro' })).body.plan).toBe('pro');
    expect((await a.get('/api/me')).body.plan).toBe('pro');
    expect((await a.get('/api/plan')).body.limits.freshFetchesPerDay).toBe(100);

    expect((await grant({ plan: 'pro', expiresAt: '2020-01-01T00:00:00Z' })).body.plan).toBe('free'); // already expired
    expect((await grant({ plan: 'pro', expiresAt: '2099-01-01T00:00:00Z' })).body.plan).toBe('pro');
    expect((await grant({ plan: 'free' })).body).toMatchObject({ plan: 'free', planExpiresAt: null });
  });

  it('validates input and refuses to grant admin', async () => {
    const { app } = testApp();
    const adm = await signIn(app, server, admin);
    await signIn(app, server, alice);
    expect((await adm.post('/api/admin/users/101/plan').set('Origin', ORIGIN).send({ plan: 'admin' })).status).toBe(400);
    expect((await adm.post('/api/admin/users/101/plan').set('Origin', ORIGIN).send({ plan: 'pro', expiresAt: 'soon' })).status).toBe(400);
    expect((await adm.post('/api/admin/users/55555/plan').set('Origin', ORIGIN).send({ plan: 'pro' })).status).toBe(404);
  });

  it('is admin-only', async () => {
    const { app } = testApp();
    const a = await signIn(app, server, alice);
    expect((await a.get('/api/admin/users')).status).toBe(403);
    expect((await a.post('/api/admin/users/101/plan').set('Origin', ORIGIN).send({ plan: 'pro' })).status).toBe(403);
    expect((await a.get('/api/me')).body.plan).toBe('free');
  });
});

describe('account deletion', () => {
  it('requires typing the login to confirm', async () => {
    const { app } = testApp();
    const a = await signIn(app, server, alice);
    const res = await a.delete('/api/me').set('Origin', ORIGIN).send({ confirm: 'nope' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('CONFIRMATION_MISMATCH');
    expect(await User.countDocuments({ githubId: 101 })).toBe(1);
  });

  it("removes the user, their PRs, usage and sessions, revokes the token, and leaves others alone", async () => {
    const { app } = testApp();
    let revokedWith = '';
    server.use(
      http.delete('https://api.github.com/applications/test-client-id/token', async ({ request: r }) => {
        revokedWith = ((await r.json()) as { access_token: string }).access_token;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const a = await signIn(app, server, alice);
    const a2 = await signIn(app, server, alice); // a second device
    const b = await signIn(app, server, bob);
    const aliceId = (await User.findOne({ githubId: 101 }))!._id;
    await PullRequest.create({ userId: aliceId, repoFullName: 'x/y', number: 1, url: 'u', title: 't', state: 'MERGED' });
    await WatchedPr.create({ userId: aliceId, repoFullName: 'x/y', repoLower: 'x/y', number: 2, url: 'u', title: 't', state: 'OPEN', checkedAt: new Date() });
    await consume(aliceId, 'freshFetches', 10);

    const res = await a.delete('/api/me').set('Origin', ORIGIN).send({ confirm: 'alice' });
    expect(res.body).toEqual({ ok: true });
    expect(revokedWith).toBe('gho_alice_token');
    expect(await User.countDocuments({ githubId: 101 })).toBe(0);
    expect(await PullRequest.countDocuments({ userId: aliceId })).toBe(0);
    expect(await WatchedPr.countDocuments({ userId: aliceId })).toBe(0); // the watchlist goes too
    expect(await UsageCounter.countDocuments({ userId: aliceId })).toBe(0);
    expect((await a.get('/api/me')).status).toBe(401);
    expect((await a2.get('/api/me')).status).toBe(401); // signed out everywhere
    expect((await b.get('/api/me')).body.login).toBe('bob');
  });
});

describe('onboarding status', () => {
  it('tracks languages → first search → first claim, and can be dismissed', async () => {
    const { app } = testApp();
    const a = await signIn(app, server, alice);
    expect((await a.get('/api/me')).body.onboarding).toEqual({ languages: false, searched: false, claimed: false, done: false, dismissed: false });
    await a.patch('/api/me').set('Origin', ORIGIN).send({ preferredLangs: ['Go'] });
    await User.updateOne({ githubId: 101 }, { $set: { firstSearchAt: new Date() } });
    expect((await a.get('/api/me')).body.onboarding).toMatchObject({ languages: true, searched: true, claimed: false, done: false });
    const dismissed = await a.patch('/api/me').set('Origin', ORIGIN).send({ onboardingDismissed: true });
    expect(dismissed.body.onboarding.dismissed).toBe(true);
    // Settings → "Show the tutorial again" brings it back; anything but true/false is rejected
    expect((await a.patch('/api/me').set('Origin', ORIGIN).send({ onboardingDismissed: false })).body.onboarding.dismissed).toBe(false);
    expect((await a.patch('/api/me').set('Origin', ORIGIN).send({ onboardingDismissed: 'yes' })).status).toBe(400);
  });
});
