import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import helmet from 'helmet';
import type { Store } from 'express-session';
import type { AppConfig } from './appConfig.js';
import { dbStatus } from './db.js';
import { loadUser, requireAdmin, requireAuth, sameOriginOnly } from './auth/middleware.js';
import { authRouter } from './auth/oauth.js';
import { apiRateLimit, authRateLimit } from './auth/rateLimits.js';
import { createSessionStore, sessionMiddleware } from './auth/session.js';
import { requireDb } from './middleware/requireDb.js';
import { adminRouter } from './routes/admin.js';
import { meRouter } from './routes/me.js';
import { planRouter } from './routes/plan.js';
import { pointsRouter } from './routes/points.js';
import './types/augment.js';

export interface AppOptions {
  config: AppConfig;
  /** Directory with the built client; served only if it exists (production). */
  clientDist?: string;
  /** Session store; defaults to MongoDB. Tests pass a MemoryStore. */
  sessionStore?: Store;
}

export function createApp(opts: AppOptions): express.Express {
  const { config } = opts;
  const prod = config.nodeEnv === 'production';
  const app = express();

  if (prod) {
    app.set('trust proxy', 1); // hosts terminate TLS at a proxy; needed for Secure cookies
    app.use(helmet({ contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'https://avatars.githubusercontent.com'] } } }));
  }
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, db: dbStatus() });
  });

  const store = opts.sessionStore ?? createSessionStore();
  app.use(sessionMiddleware(config, store, { requireDbForStore: !opts.sessionStore }));
  app.use('/api', loadUser, apiRateLimit(config), sameOriginOnly(config.appOrigin));

  // Public
  app.use('/api/auth', authRateLimit(), authRouter(config));
  app.use('/api', pointsRouter);

  // Signed-in only
  const signedIn = [requireDb, requireAuth(config)];
  app.use('/api/me', ...signedIn, meRouter(config, store));
  app.use('/api/plan', ...signedIn, planRouter);
  app.use('/api/admin', ...signedIn, requireAdmin, adminRouter(config));

  app.use('/api', (_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Not found' });
  });

  const dist = opts.clientDist;
  if (dist && fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    // Express 5 catch-all for React Router
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ code: 'SERVER_ERROR', error: 'Something went wrong.' });
  });
  return app;
}
