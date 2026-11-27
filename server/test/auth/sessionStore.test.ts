import { afterAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createSessionStore } from '../../src/auth/session.js';

let mongod: MongoMemoryServer | undefined;
afterAll(async () => {
  await mongoose.disconnect();
  await mongod?.stop();
});

describe('createSessionStore', () => {
  it('survives a failed first connection and works once the database connects', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown) => unhandled.push(e);
    process.on('unhandledRejection', onUnhandled);
    try {
      const store = createSessionStore(); // created before any connection, like at server start

      // First attempt fails (what happens with the Atlas SRV/IP problems)
      await mongoose.connect('mongodb://127.0.0.1:1/nope', { serverSelectionTimeoutMS: 300 }).catch(() => undefined);
      await new Promise((r) => setTimeout(r, 100));
      expect(unhandled).toEqual([]);

      // A later attempt succeeds; the store must now work
      await mongoose.disconnect();
      mongod = await MongoMemoryServer.create();
      await mongoose.connect(mongod.getUri());
      await new Promise<void>((resolve, reject) =>
        store.set('sid-1', { cookie: { originalMaxAge: 1000 }, userId: 'u1' } as never, (err) => (err ? reject(err) : resolve())),
      );
      const got = await new Promise<unknown>((resolve, reject) => store.get('sid-1', (err, s) => (err ? reject(err) : resolve(s))));
      expect(got).toMatchObject({ userId: 'u1' });
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});
