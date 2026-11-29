import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import session from 'express-session';
import { createApp } from '../src/app.js';
import { testConfig } from './helpers.js';

describe('production static serving', () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<html>spa</html>');
  fs.mkdirSync(path.join(dist, 'assets'));
  fs.writeFileSync(path.join(dist, 'assets', 'index-abc123.js'), 'console.log(1)');
  fs.writeFileSync(path.join(dist, 'favicon.svg'), '<svg/>');
  const app = createApp({ config: testConfig(), clientDist: dist, sessionStore: new session.MemoryStore() });

  it('serves index.html for client-side routes', async () => {
    const res = await request(app).get('/tracker');
    expect(res.status).toBe(200);
    expect(res.text).toContain('spa');
  });
  it('does not swallow unknown /api routes', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('spa');
  });

  it('caches hashed build assets for a year', async () => {
    const res = await request(app).get('/assets/index-abc123.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });
  it('a missing asset (an old build after a deploy) is a 404, not the app page', async () => {
    const res = await request(app).get('/assets/index-old999.js');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('spa');
  });
  it('other public files keep default caching (the browser re-checks them)', async () => {
    const res = await request(app).get('/favicon.svg');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=0');
  });
  it('API responses are never cached (they carry personal data)', async () => {
    for (const url of ['/api/health', '/api/me', '/api/nope']) {
      const res = await request(app).get(url);
      expect(res.headers['cache-control'], url).toBe('no-store');
    }
  });
  it('index.html is always re-checked, from / and from client-side routes', async () => {
    for (const url of ['/', '/index.html', '/dashboard']) {
      const res = await request(app).get(url);
      expect(res.headers['cache-control'], url).toBe('no-cache');
    }
  });
});
