import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/env.js';

describe('GET /api/health', () => {
  it('returns ok and db status', async () => {
    const res = await request(createApp()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(['up', 'down']).toContain(res.body.db);
  });
});

describe('parseEnv', () => {
  it('rejects missing required vars with a clear message', () => {
    expect(() => parseEnv({})).toThrow(/MONGODB_URI/);
  });
  it('accepts a minimal valid env', () => {
    const env = parseEnv({ MONGODB_URI: 'mongodb://x/y', GITHUB_TOKEN: 't' });
    expect(env.PORT).toBe(4000);
    expect(env.APP_PASSWORD).toBeUndefined();
  });
});
