import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { describeDbError } from '../src/db.js';
import { createApp } from '../src/app.js';

describe('describeDbError', () => {
  it('explains an Atlas TLS rejection as an IP access-list problem', () => {
    const err = Object.assign(new Error('Server selection timed out'), {
      name: 'MongooseServerSelectionError',
      reason: { servers: new Map([['a:27017', { error: { message: 'SSL routines:ssl3_read_bytes:tlsv1 alert internal error' } }]]) },
    });
    expect(describeDbError(err)).toMatch(/Network Access/);
  });
  it('explains bad credentials', () => {
    expect(describeDbError(new Error('bad auth : Authentication failed.'))).toMatch(/username or password/);
  });
  it('explains DNS failures and local refusals', () => {
    expect(describeDbError(Object.assign(new Error('querySrv ENOTFOUND _mongodb._tcp.x'), { code: 'ENOTFOUND' }))).toMatch(/host/);
    expect(describeDbError(new Error('connect ECONNREFUSED 127.0.0.1:27017'))).toMatch(/mongod/);
  });
  it('never echoes the connection string', () => {
    const msg = describeDbError(new Error('failed for mongodb+srv://user:secret@cluster0.example.net'));
    expect(msg).not.toContain('secret');
  });
});

describe('while the database is down', () => {
  const app = createApp(); // no connection in this test file
  it('health still answers and reports db down', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.db).toBe('down');
  });
  it('public scoring endpoints still work', async () => {
    expect((await request(app).get('/api/config/levels')).status).toBe(200);
  });
  it('database routes answer 503 quickly instead of hanging', async () => {
    const res = await request(app).get('/api/me');
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('DB_UNAVAILABLE');
  });
});
