import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { encryptToken } from '../../src/auth/tokenCrypto.js';
import { createClientFactory, isGitHubAuthError, TokenRevokedError } from '../../src/github/clientFor.js';
import { User } from '../../src/models/User.js';
import { onUnhandled, startDb } from '../helpers.js';

const BASE = 'https://api.test.github';
const key = randomBytes(32);
const server = setupServer();
let stopDb: () => Promise<void>;
beforeAll(async () => {
  server.listen({ onUnhandledRequest: onUnhandled });
  stopDb = await startDb();
});
afterEach(() => server.resetHandlers());
afterAll(async () => {
  server.close();
  await stopDb();
});
beforeEach(() => User.deleteMany({}));

const makeUser = (githubId: number, token: string) => User.create({ githubId, login: `u${githubId}`, tokenEnc: encryptToken(token, key) });

describe('clientFor(user)', () => {
  it("calls GitHub with that user's own token", async () => {
    const seen: string[] = [];
    server.use(
      http.get(`${BASE}/search/issues`, ({ request }) => {
        seen.push(request.headers.get('authorization') ?? '');
        return HttpResponse.json({ total_count: 0, incomplete_results: false, items: [] });
      }),
    );
    const factory = createClientFactory(key, { baseUrl: BASE, retryEnabled: false });
    const [a, b] = [await makeUser(1, 'tok-a'), await makeUser(2, 'tok-b')];
    await (await factory.clientFor(a._id)).searchIssues('x');
    await (await factory.clientFor(b._id)).searchIssues('x');
    expect(seen).toEqual(['token tok-a', 'token tok-b']);
  });

  it('reuses a cached client per user, and gets a new one after a new sign-in', async () => {
    const factory = createClientFactory(key, { baseUrl: BASE });
    const u = await makeUser(1, 'tok-1');
    const first = await factory.clientFor(u._id);
    expect(await factory.clientFor(u._id)).toBe(first);
    await User.updateOne({ _id: u._id }, { $set: { tokenEnc: encryptToken('tok-2', key) } });
    expect(await factory.clientFor(u._id)).not.toBe(first);
  });

  it('keeps the cache bounded', async () => {
    const factory = createClientFactory(key, { baseUrl: BASE, max: 2 });
    for (let i = 1; i <= 4; i++) await factory.clientFor((await makeUser(i, `t${i}`))._id);
    expect(factory.cacheSize()).toBe(2);
  });

  it('refuses users whose token was revoked, or who have no token', async () => {
    const factory = createClientFactory(key, { baseUrl: BASE });
    const u = await makeUser(1, 'tok');
    await factory.markTokenRevoked(u._id);
    await expect(factory.clientFor(u._id)).rejects.toBeInstanceOf(TokenRevokedError);
    const noToken = await User.create({ githubId: 2, login: 'x' });
    await expect(factory.clientFor(noToken._id)).rejects.toBeInstanceOf(TokenRevokedError);
  });

  it('recognises GitHub 401s', () => {
    expect(isGitHubAuthError({ status: 401 })).toBe(true);
    expect(isGitHubAuthError({ status: 403 })).toBe(false);
  });
});
