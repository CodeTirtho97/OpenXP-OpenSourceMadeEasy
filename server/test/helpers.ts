import session from 'express-session';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { http, HttpResponse } from 'msw';
import type { SetupServerApi } from 'msw/node';
import type { AppConfig } from '../src/appConfig.js';
import { createApp, type AppOptions } from '../src/app.js';
import { GITHUB_TOKEN_URL, GITHUB_USER_URL } from '../src/auth/oauth.js';

export const ORIGIN = 'http://localhost:5173';
export const ADMIN_GITHUB_ID = 999;

export function testConfig(over: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: 'test',
    sessionSecret: 'test-session-secret-that-is-long-enough-123',
    tokenKey: Buffer.alloc(32, 7),
    githubClientId: 'test-client-id',
    githubClientSecret: 'test-client-secret',
    callbackUrl: `${ORIGIN}/api/auth/callback`,
    appOrigin: ORIGIN,
    adminIds: [ADMIN_GITHUB_ID],
    ...over,
  };
}

export function testApp(over: Partial<AppConfig> = {}, store: session.Store = new session.MemoryStore(), extra: Partial<AppOptions> = {}) {
  const app = createApp({
    config: testConfig(over),
    sessionStore: store,
    github: { throttleEnabled: false, retryEnabled: false },
    log: () => undefined,
    autoSyncOnSignIn: false,
    requestLogger: null,
    ...extra,
  });
  return { app, store };
}

export async function startDb() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  return async () => {
    await mongoose.disconnect();
    await mongod.stop();
  };
}

/** MSW: let requests to the local test server through, fail loudly on anything else unmocked. */
export const onUnhandled = (req: Request, print: { error(): void }) => {
  const host = new URL(req.url).hostname;
  if (host === '127.0.0.1' || host === 'localhost' || host === '::1') return;
  print.error();
};

export interface FakeGitHubUser {
  id: number;
  login: string;
  token?: string;
}

/** Mocks GitHub's token exchange and /user for one sign-in. */
export function mockGitHubSignIn(server: SetupServerApi, user: FakeGitHubUser) {
  const token = user.token ?? `gho_${user.login}_token`;
  server.use(
    http.post(GITHUB_TOKEN_URL, () => HttpResponse.json({ access_token: token, token_type: 'bearer', scope: 'read:user' })),
    http.get(GITHUB_USER_URL, ({ request }) =>
      request.headers.get('authorization') === `Bearer ${token}`
        ? HttpResponse.json({ id: user.id, login: user.login, avatar_url: `https://avatars.githubusercontent.com/u/${user.id}` })
        : HttpResponse.json({ message: 'Bad credentials' }, { status: 401 }),
    ),
  );
  return token;
}

/** Runs the full OAuth flow and returns a supertest agent that holds the session cookie. */
export async function signIn(app: Parameters<typeof request.agent>[0], server: SetupServerApi, user: FakeGitHubUser) {
  mockGitHubSignIn(server, user);
  const agent = request.agent(app);
  const login = await agent.get('/api/auth/login');
  const state = new URL(login.headers.location).searchParams.get('state');
  const cb = await agent.get(`/api/auth/callback?code=test-code&state=${state}`);
  if (cb.status !== 302 || cb.headers.location !== '/dashboard') throw new Error(`sign-in failed: ${cb.status} ${cb.headers.location}`);
  return agent;
}
