import type { RequestHandler } from 'express';
import session, { type Store } from 'express-session';
import { MongoStore } from 'connect-mongo';
import mongoose from 'mongoose';
import type { MongoClient } from 'mongodb';
import type { AppConfig } from '../appConfig.js';
import { dbStatus } from '../db.js';

export const SESSION_COOKIE = 'openxp.sid';
export const SESSION_COLLECTION = 'sessions';
const THIRTY_DAYS_S = 30 * 24 * 3600;

/**
 * Resolves with the Mongo client once a connection succeeds; never rejects. (Mongoose's own
 * `asPromise()` rejects on the first failed attempt, which crashed the server whenever the first
 * try failed and db.ts's retry later succeeded.)
 */
function whenConnected(): Promise<MongoClient> {
  const conn = mongoose.connection;
  if (conn.readyState === 1) return Promise.resolve(conn.getClient());
  return new Promise((resolve) => conn.once('connected', () => resolve(conn.getClient())));
}

/** Sessions live in MongoDB (connect-mongo); tests pass a MemoryStore. */
export function createSessionStore(): Store {
  return MongoStore.create({
    clientPromise: whenConnected(),
    collectionName: SESSION_COLLECTION,
    ttl: THIRTY_DAYS_S,
    stringify: false, // store the session as an object so we can find a user's sessions on account deletion
  });
}

/** Session cookie handling (httpOnly, SameSite=Lax, Secure in production); skipped while the database is down. */
export function sessionMiddleware(cfg: AppConfig, store: Store, { requireDbForStore }: { requireDbForStore: boolean }): RequestHandler {
  const handler = session({
    name: SESSION_COOKIE,
    secret: cfg.sessionSecret,
    store,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: { httpOnly: true, sameSite: 'lax', secure: cfg.nodeEnv === 'production', maxAge: THIRTY_DAYS_S * 1000 },
  });
  // While the database is down a Mongo-backed store would make every request wait, so skip sessions then.
  return (req, res, next) => (requireDbForStore && dbStatus() !== 'up' ? next() : handler(req, res, next));
}

type SessionMap = Record<string, { userId?: string }>;

/** All session ids that belong to a user (MongoDB store, or any store that can list its sessions). */
async function userSessionIds(store: Store, userId: string): Promise<string[]> {
  if (store instanceof MongoStore) {
    const docs = await mongoose.connection.collection<{ _id: string }>(SESSION_COLLECTION).find({ 'session.userId': userId }).project({ _id: 1 }).toArray();
    return docs.map((d) => String(d._id));
  }
  if (!store.all) return [];
  const all = await new Promise<unknown>((resolve, reject) => store.all!((err, sessions) => (err ? reject(err) : resolve(sessions))));
  if (!all || Array.isArray(all)) return [];
  return Object.entries(all as SessionMap)
    .filter(([, data]) => data?.userId === userId)
    .map(([sid]) => sid);
}

/** How many other devices or browsers the user is signed in on (sessions other than this one). */
export async function countOtherSessions(store: Store, userId: string, currentSid: string): Promise<number> {
  return (await userSessionIds(store, userId)).filter((sid) => sid !== currentSid).length;
}

/** Signs the user out everywhere except this session. Returns how many were ended. */
export async function destroyOtherSessions(store: Store, userId: string, currentSid: string): Promise<number> {
  const others = (await userSessionIds(store, userId)).filter((sid) => sid !== currentSid);
  await Promise.all(others.map((sid) => new Promise<void>((resolve) => store.destroy(sid, () => resolve()))));
  return others.length;
}

/** Signs a user out everywhere (used when the account is deleted). */
export async function destroyUserSessions(store: Store, userId: string): Promise<void> {
  if (store instanceof MongoStore) {
    await mongoose.connection.collection(SESSION_COLLECTION).deleteMany({ 'session.userId': userId });
    return;
  }
  if (!store.all) return;
  const all = await new Promise<unknown>((resolve, reject) => store.all!((err, sessions) => (err ? reject(err) : resolve(sessions))));
  if (all && !Array.isArray(all)) {
    for (const [sid, data] of Object.entries(all as Record<string, { userId?: string }>)) {
      if (data?.userId === userId) await new Promise<void>((resolve) => store.destroy(sid, () => resolve()));
    }
  }
}
