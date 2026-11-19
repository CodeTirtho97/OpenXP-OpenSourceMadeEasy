import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { dbStatus } from './db.js';

export interface AppOptions {
  /** Directory with the built client; served only if it exists (production). */
  clientDist?: string;
}

export function createApp(opts: AppOptions = {}): express.Express {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, db: dbStatus() });
  });

  const dist = opts.clientDist;
  if (dist && fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    // Express 5 catch-all for React Router; never swallow /api
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  return app;
}
