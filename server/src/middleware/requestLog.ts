import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

export type LogLine = Record<string, string | number | boolean | null | undefined>;
export type Logger = (line: LogLine) => void;

/** One JSON object per line: easy to search in any host's log viewer. */
export const jsonLogger: Logger = (line) => console.log(JSON.stringify({ t: new Date().toISOString(), ...line }));

/**
 * Gives every request an id (returned as X-Request-Id, so a user can quote it) and, when enabled, logs
 * method, path, status, duration and user id. Never the query string, body, cookies or tokens.
 */
export function requestLog(log: Logger | null): RequestHandler {
  return (req, res, next) => {
    const id = randomUUID();
    res.locals.requestId = id;
    res.setHeader('X-Request-Id', id);
    // Capture the full path now: routers rewrite req.path relative to their mount point while routing
    const path = req.originalUrl.split('?')[0];
    if (!log || !path.startsWith('/api') || path === '/api/health') return next();
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      log({
        level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
        id,
        method: req.method,
        path,
        status: res.statusCode,
        ms: Math.round(Number(process.hrtime.bigint() - start) / 1e6),
        user: req.user ? String(req.user._id) : null,
      });
    });
    next();
  };
}
