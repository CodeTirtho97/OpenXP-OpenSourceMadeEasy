import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { vi } from 'vitest';
import { Repo } from '../src/models/Repo.js';
import { setupServer } from 'msw/node';
import { logDatabaseSize } from '../src/dbStats.js';
import type { LogLine } from '../src/middleware/requestLog.js';
import { User } from '../src/models/User.js';
import { ADMIN_GITHUB_ID, ORIGIN, onUnhandled, signIn, startDb, testApp } from './helpers.js';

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

describe('request logging', () => {
  it('logs method, path, status, duration and user, never the query string, and returns a request id', async () => {
    const lines: LogLine[] = [];
    const { app } = testApp({}, undefined, { requestLogger: (l) => lines.push(l) });
    const res = await request(app).get('/api/config/levels?token=secret123');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ level: 'info', method: 'GET', path: '/api/config/levels', status: 200, user: null, id: res.headers['x-request-id'] });
    expect(typeof lines[0].ms).toBe('number');
    expect(JSON.stringify(lines)).not.toContain('secret123');
  });

  it('does not log health checks (uptime monitors would flood the logs)', async () => {
    const lines: LogLine[] = [];
    const { app } = testApp({}, undefined, { requestLogger: (l) => lines.push(l) });
    await request(app).get('/api/health');
    expect(lines).toHaveLength(0);
  });

  it('logs the signed-in user id and marks 4xx as warn', async () => {
    const lines: LogLine[] = [];
    const { app } = testApp({}, undefined, { requestLogger: (l) => lines.push(l) });
    const agent = await signIn(app, server, { id: 1, login: 'alice' });
    await agent.get('/api/me');
    await agent.get('/api/nope');
    const id = String((await User.findOne({ githubId: 1 }))!._id);
    expect(lines.find((l) => l.path === '/api/me')).toMatchObject({ user: id, status: 200 });
    expect(lines.find((l) => l.path === '/api/nope')).toMatchObject({ level: 'warn', status: 404 });
  });
});

describe('errors', () => {
  it('a malformed JSON body is a 400, not a server error', async () => {
    const { app } = testApp();
    const res = await request(app).post('/api/points/preview').set('Origin', ORIGIN).set('Content-Type', 'application/json').send('{"bad json');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_INPUT');
  });

  it('unexpected errors return { code, error, requestId } and are logged with the request id', async () => {
    const lines: LogLine[] = [];
    const { app } = testApp({}, undefined, { requestLogger: (l) => lines.push(l) });
    const agent = await signIn(app, server, { id: 5, login: 'bob' });
    const spy = vi.spyOn(Repo, 'findById').mockImplementation(() => {
      throw new Error('kaboom');
    });
    try {
      const res = await agent.get(`/api/repos/${new Types.ObjectId()}/docs`);
      expect(res.status).toBe(500);
      expect(res.body).toMatchObject({ code: 'SERVER_ERROR', error: 'Something went wrong.', requestId: res.headers['x-request-id'] });
      expect(JSON.stringify(res.body)).not.toContain('kaboom'); // internals never reach the client
      expect(lines.find((l) => l.level === 'error' && l.error === 'kaboom')).toMatchObject({ id: res.headers['x-request-id'], path: expect.stringMatching(/^\/api\/repos\/.+\/docs$/) });
    } finally {
      spy.mockRestore();
    }
  });
});

describe('health', () => {
  it('reports database status, version and uptime', async () => {
    const res = await request(testApp().app).get('/api/health');
    expect(res.body).toMatchObject({ ok: true, db: 'up', version: expect.stringMatching(/^\d+\.\d+\.\d+$/), uptimeSeconds: expect.any(Number) });
  });
});

describe('no secrets in responses (plan §13.7 hardening)', () => {
  it('never returns tokens from /api/me, /api/admin/users or PATCH /api/me', async () => {
    const { app } = testApp();
    const admin = await signIn(app, server, { id: ADMIN_GITHUB_ID, login: 'the-admin' });
    const bodies = [
      (await admin.get('/api/me')).text,
      (await admin.get('/api/admin/users')).text,
      (await admin.patch('/api/me').set('Origin', ORIGIN).send({ weeklyGoal: 2 })).text,
    ];
    for (const b of bodies) {
      expect(b).not.toMatch(/tokenEnc|gho_|access_token|v1:/);
    }
  });
});

describe('database size report', () => {
  it('logs usage against the free tier and document counts', async () => {
    await User.create({ githubId: 77, login: 'x' });
    const lines: string[] = [];
    await logDatabaseSize((m) => lines.push(m));
    expect(lines[0]).toMatch(/^Database: [\d.]+ MB used \(\d+% of the 512 MB free tier\)/);
    expect(lines[0]).toMatch(/users \d+/);
  });
});
