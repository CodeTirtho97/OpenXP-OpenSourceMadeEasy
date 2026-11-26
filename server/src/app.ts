import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { dbStatus } from './db.js';
import { basicAuth } from './auth/basicAuth.js';
import { meRouter } from './routes/me.js';
import { pointsRouter } from './routes/points.js';

export interface AppOptions {
  /** Directory with the built client; served only if it exists (production). */
  clientDist?: string;
  /** If set, every route except /api/health requires HTTP Basic auth with this password. */
  appPassword?: string;
}

export function createApp(opts: AppOptions = {}): express.Express {
  const app = express();
  app.use(express.json());
  if (opts.appPassword) app.use(basicAuth(opts.appPassword));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, db: dbStatus() });
  });
  app.use('/api', pointsRouter); // public, read-only/pure
  app.use('/api', meRouter);

  const dist = opts.clientDist;
  if (dist && fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    // Express 5 catch-all for React Router; never swallow /api
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ error: err.message });
  });
  return app;
}
