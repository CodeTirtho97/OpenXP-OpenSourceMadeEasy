import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { testApp } from './helpers.js';
import { parseAdminIds, parseEnv } from '../src/env.js';

describe('GET /api/health', () => {
  it('returns ok and db status', async () => {
    const res = await request(testApp().app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(['up', 'down']).toContain(res.body.db);
  });
});

const validEnv = {
  MONGODB_URI: 'mongodb://x/y',
  SESSION_SECRET: 's'.repeat(44),
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  GITHUB_CLIENT_ID: 'id',
  GITHUB_CLIENT_SECRET: 'secret',
  GITHUB_CALLBACK_URL: 'http://localhost:5173/api/auth/callback',
  APP_ORIGIN: 'http://localhost:5173/',
  ADMIN_GITHUB_IDS: '180113600',
};

describe('parseEnv', () => {
  it('rejects missing required vars with a clear message', () => {
    expect(() => parseEnv({})).toThrow(/MONGODB_URI/);
  });
  it('accepts a minimal valid env', () => {
    const env = parseEnv(validEnv);
    expect(env.PORT).toBe(4000);
    expect(env.ADMIN_GITHUB_IDS).toEqual([180113600]);
    expect(env.APP_ORIGIN).toBe('http://localhost:5173');
  });
  it('rejects an encryption key that is not 32 bytes', () => {
    expect(() => parseEnv({ ...validEnv, TOKEN_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64') })).toThrow(/32 random bytes/);
  });
  it('rejects a short session secret', () => {
    expect(() => parseEnv({ ...validEnv, SESSION_SECRET: 'short' })).toThrow(/SESSION_SECRET/);
  });
  it('PRO_REQUEST_EMAIL is optional: blank means "not set", a bad address is rejected', () => {
    expect(parseEnv(validEnv).PRO_REQUEST_EMAIL).toBeUndefined();
    expect(parseEnv({ ...validEnv, PRO_REQUEST_EMAIL: '   ' }).PRO_REQUEST_EMAIL).toBeUndefined();
    expect(parseEnv({ ...validEnv, PRO_REQUEST_EMAIL: ' admin@example.com ' }).PRO_REQUEST_EMAIL).toBe('admin@example.com');
    expect(() => parseEnv({ ...validEnv, PRO_REQUEST_EMAIL: 'not-an-email' })).toThrow(/PRO_REQUEST_EMAIL/);
  });
});

describe('parseAdminIds', () => {
  it.each([
    ['', []],
    ['123', [123]],
    [' 123 , 456 ', [123, 456]],
    ['123,,abc,-4,0,7.5,456', [123, 456]],
  ])('%j → %j', (raw, ids) => {
    expect(parseAdminIds(raw)).toEqual(ids);
  });
});
