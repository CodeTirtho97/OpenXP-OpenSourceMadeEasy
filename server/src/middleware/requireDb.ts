import type { RequestHandler } from 'express';
import { dbStatus } from '../db.js';

/** For routes that need the database: answer 503 quickly instead of hanging while it's down. */
export const requireDb: RequestHandler = (_req, res, next) => {
  if (dbStatus() === 'up') return next();
  res.status(503).json({ code: 'DB_UNAVAILABLE', error: 'The database is unavailable. Please try again shortly.' });
};
