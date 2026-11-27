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
});
