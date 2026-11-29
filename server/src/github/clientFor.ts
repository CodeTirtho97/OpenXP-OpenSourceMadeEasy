import type { Types } from 'mongoose';
import { decryptToken } from '../auth/tokenCrypto.js';
import { User } from '../models/User.js';
import { createGitHubClient, type ClientOptions, type GitHubClient } from './client.js';

export class TokenRevokedError extends Error {
  constructor() {
    super('GitHub token was revoked or expired');
    this.name = 'TokenRevokedError';
  }
}

/** True when GitHub rejected the token (401), i.e. it was revoked or expired. */
export const isGitHubAuthError = (err: unknown) => (err as { status?: number })?.status === 401;

/**
 * Per-user GitHub clients (each with its own throttle state and serial search queue), cached by
 * the encrypted token so a new sign-in automatically gets a fresh client.
 */
export function createClientFactory(tokenKey: Buffer, opts: Omit<ClientOptions, 'token'> & { max?: number; ttlMs?: number } = {}) {
  const max = opts.max ?? 100;
  const ttlMs = opts.ttlMs ?? 30 * 60 * 1000;
  const cache = new Map<string, { client: GitHubClient; expires: number }>();

  async function clientFor(userId: Types.ObjectId | string): Promise<GitHubClient> {
    const user = await User.findById(userId).select('+tokenEnc tokenInvalid');
    if (!user?.tokenEnc || user.tokenInvalid) throw new TokenRevokedError();
    const hit = cache.get(user.tokenEnc);
    if (hit && hit.expires > Date.now()) return hit.client;

    const client = createGitHubClient({ ...opts, token: decryptToken(user.tokenEnc, tokenKey) });
    cache.delete(user.tokenEnc);
    cache.set(user.tokenEnc, { client, expires: Date.now() + ttlMs });
    while (cache.size > max) cache.delete(cache.keys().next().value!); // drop the oldest
    return client;
  }

  /** Call when GitHub answers 401: the user must sign in again. */
  async function markTokenRevoked(userId: Types.ObjectId | string): Promise<void> {
    await User.updateOne({ _id: userId }, { $set: { tokenInvalid: true } });
  }

  return { clientFor, markTokenRevoked, cacheSize: () => cache.size };
}
