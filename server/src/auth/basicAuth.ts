import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';

const digest = (s: string) => createHash('sha256').update(s).digest();

/** HTTP Basic auth with a single shared password (any username). Skips /api/health. */
export function basicAuth(password: string): RequestHandler {
  const expected = digest(password);
  return (req, res, next) => {
    if (req.path === '/api/health') return next();
    const header = req.headers.authorization ?? '';
    if (header.startsWith('Basic ')) {
      const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
      const given = decoded.slice(decoded.indexOf(':') + 1);
      if (timingSafeEqual(digest(given), expected)) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="OpenXP"').status(401).send('Authentication required');
  };
}
