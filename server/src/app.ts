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
import { issuesRouter } from './routes/issues.js';
import { searchRouter } from './routes/search.js';
import { watchRouter } from './routes/watch.js';
import { presetsRouter } from './routes/presets.js';
import { suggestionsRouter } from './routes/suggestions.js';
import { claimCheckRouter, claimsRouter } from './routes/claims.js';
import { repoDocsRouter, resourcesRouter } from './routes/resources.js';
import { prsRouter } from './routes/prs.js';
import { syncPullRequests } from './tracker/prSync.js';
import { User } from './models/User.js';
import { createSearchService } from './fetch/searchService.js';
import { createClientFactory } from './github/clientFor.js';
import { cacheConfig, type CacheConfig } from './config/index.js';
import type { ClientOptions } from './github/client.js';
import { pointsRouter, publicPlans } from './routes/points.js';
import './types/augment.js';
import { jsonLogger, requestLog, type Logger } from './middleware/requestLog.js';
import { createRequire } from 'node:module';
import { recordEvent, shortStack } from './monitor/events.js';

export const { version } = createRequire(import.meta.url)('../package.json') as { version: string };
export const startedAt = Date.now();

export interface AppOptions {
  config: AppConfig;
  /** Directory with the built client; served only if it exists (production). */
  clientDist?: string;
  /** Session store; defaults to MongoDB. Tests pass a MemoryStore. */
  sessionStore?: Store;
  /** Overrides for cache.json (tests). */
  cacheConfig?: Partial<CacheConfig>;
  /** GitHub client options (tests disable throttling/retries). */
  github?: Omit<ClientOptions, 'token'>;
  /** Fetch-job log lines (tests silence them). */
  log?: (msg: string) => void;
  /** Sync PRs in the background after sign-in (default true; tests turn it off unless they test it). */
  autoSyncOnSignIn?: boolean;
  /** Structured request/error logging; defaults to on in production. Pass null to silence. */
  requestLogger?: Logger | null;
}

const AUTO_SYNC_HOURS = 6;

/** Builds the Express app: security headers, sessions, rate limits, every /api route, the built client and the error handler. */
export function createApp(opts: AppOptions): express.Express {
  const { config } = opts;
  const prod = config.nodeEnv === 'production';
  const app = express();

  if (prod) {
    app.set('trust proxy', 1); // hosts terminate TLS at a proxy; needed for Secure cookies
    app.use(helmet({ contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'https://avatars.githubusercontent.com'] } } }));
  }
  const logger = opts.requestLogger !== undefined ? opts.requestLogger : prod ? jsonLogger : null;
  app.use(requestLog(logger));
  app.use(express.json({ limit: '100kb' }));
  // API responses carry personal data (profile, claims, admin views): never keep them in a browser or proxy cache
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, db: dbStatus(), version, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) });
  });

  const store = opts.sessionStore ?? createSessionStore();
  app.use(sessionMiddleware(config, store, { requireDbForStore: !opts.sessionStore }));
  app.use('/api', loadUser, apiRateLimit(config), sameOriginOnly(config.appOrigin));

  // Public
  const cfg = { ...cacheConfig, ...opts.cacheConfig };
  const github = createClientFactory(config.tokenKey, opts.github);
  const log = opts.log ?? ((m: string) => console.info(m));

  // After sign-in: sync PRs in the background if the last sync is older than 6 hours (free)
  const onSignIn = async (userId: string) => {
    if (opts.autoSyncOnSignIn === false) return;
    const user = await User.findById(userId);
    if (!user || (user.lastPrSyncAt && Date.now() - user.lastPrSyncAt.getTime() < AUTO_SYNC_HOURS * 3600_000)) return;
    syncPullRequests(user, await github.clientFor(user._id))
      .then((s) => s.merged.length && log(`[sync ${user.login}] ${s.merged.length} new merge(s)`))
      .catch((err) => {
        log(`[sync ${user.login}] failed: ${(err as Error).message}`);
        recordEvent({ kind: 'error', message: `Sign-in PR sync failed: ${(err as Error).message}`, source: `pr-sync (${user.login})`, detail: shortStack(err) });
      });
  };

  app.use('/api/auth', authRateLimit(), authRouter(config, { onSignIn }));
  app.get('/api/config/plans', publicPlans(config.proRequestEmail));
  app.use('/api', pointsRouter);
  app.use('/api', resourcesRouter);

  // Signed-in only
  const searchService = createSearchService({ clientFor: github.clientFor, markTokenRevoked: github.markTokenRevoked, cfg, log: opts.log });
  app.locals.searchService = searchService;

  const signedIn = [requireDb, requireAuth(config)];
  /** Auth middleware that only applies to the given /api prefixes. */
  const signedInRoutes = (prefixes: string[]): express.RequestHandler[] =>
    signedIn.map((mw) => (req, res, next) => (prefixes.some((p) => req.path === p || req.path.startsWith(`${p}/`) || req.path.startsWith(`${p}.`)) ? mw(req, res, next) : next()));
  app.use('/api/me', ...signedIn, meRouter(config, store));
  app.use('/api/plan', ...signedIn, planRouter);
  app.use(
    '/api/admin',
    ...signedIn,
    requireAdmin,
    adminRouter(config, { version, startedAt, jobs: () => ({ active: searchService.runner.active, queued: searchService.runner.queued }), clientFor: github.clientFor }),
  );
  app.use('/api/search', ...signedIn, searchRouter(searchService));
  app.use('/api/watch', ...signedIn, watchRouter({ clientFor: github.clientFor, markTokenRevoked: github.markTokenRevoked, service: searchService }));
  app.use('/api/presets', ...signedIn, presetsRouter);
  app.use('/api/suggestions', ...signedIn, suggestionsRouter);
  app.use('/api/claims', ...signedIn, claimCheckRouter({ clientFor: github.clientFor, markTokenRevoked: github.markTokenRevoked }), claimsRouter);
  app.use('/api/repos', ...signedIn, repoDocsRouter);
  app.use('/api', ...signedInRoutes(['/prs', '/export', '/gsoc-meter', '/progress']), prsRouter({ clientFor: github.clientFor, markTokenRevoked: github.markTokenRevoked }));
  app.use('/api/issues', ...signedIn, issuesRouter({ clientFor: github.clientFor, markTokenRevoked: github.markTokenRevoked, cfg }));

  app.use('/api', (_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Not found' });
  });

  const dist = opts.clientDist;
  if (dist && fs.existsSync(path.join(dist, 'index.html'))) {
    // Vite's /assets files have a content hash in their name: cache them for a year, never re-check.
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', index: false }));
    // A missing asset (an old build's chunk, after a deploy) is a plain 404, never the app page or a logged error
    app.use('/assets', (_req, res) => {
      res.status(404).end();
    });
    // Other public files (logos, icons) keep fixed names: default caching (the browser re-checks them).
    // index.html is always re-checked so deploys show at once.
    app.use(
      express.static(dist, {
        setHeaders: (res, file) => {
          if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
        },
      }),
    );
    // Express 5 catch-all for React Router
    app.get('/{*splat}', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use((err: Error & { type?: string; status?: number }, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    // Malformed JSON bodies are the client's fault, not a server error
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large')
      return res.status(err.status ?? 400).json({ code: 'INVALID_INPUT', error: 'The request body could not be read.' });
    (logger ?? jsonLogger)({
      level: 'error',
      id: res.locals.requestId,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      error: err.message,
      stack: err.stack?.split('\n').slice(0, 4).join(' | '),
    });
    recordEvent({ kind: 'error', message: err.message || 'Unknown error', source: `${req.method} ${req.originalUrl.split('?')[0]}`, detail: shortStack(err) });
    res.status(500).json({ code: 'SERVER_ERROR', error: 'Something went wrong.', requestId: res.locals.requestId });
  });
  return app;
}
