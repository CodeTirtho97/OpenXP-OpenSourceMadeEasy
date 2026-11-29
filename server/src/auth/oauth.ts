import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import type { AppConfig } from '../appConfig.js';
import { dbStatus } from '../db.js';
import { User } from '../models/User.js';
import { SESSION_COOKIE } from './session.js';
import { encryptToken } from './tokenCrypto.js';

export const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
export const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
export const GITHUB_USER_URL = 'https://api.github.com/user';
// Identity only. Public data is readable with any token; the app never asks for write access.
const SCOPE = 'read:user';

function sameString(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Sign in with GitHub (/login → GitHub → /callback) and sign out (/logout). */
export function authRouter(cfg: AppConfig, hooks: { onSignIn?(userId: string): unknown } = {}): Router {
  const router = Router();

  router.get('/login', (req, res, next) => {
    if (!req.session) return res.redirect('/login?error=db_unavailable');
    const state = randomBytes(16).toString('hex');
    req.session.oauthState = state;
    req.session.save((err) => {
      if (err) return next(err);
      const url = new URL(GITHUB_AUTHORIZE_URL);
      url.searchParams.set('client_id', cfg.githubClientId);
      url.searchParams.set('redirect_uri', cfg.callbackUrl);
      url.searchParams.set('scope', SCOPE);
      url.searchParams.set('state', state);
      res.redirect(url.toString());
    });
  });

  router.get('/callback', async (req, res, next) => {
    const fail = (code: string) => res.redirect(`/login?error=${code}`);
    if (!req.session || dbStatus() !== 'up') return fail('db_unavailable');

    const { code, state, error } = req.query as Record<string, string | undefined>;
    const expected = req.session.oauthState;
    delete req.session.oauthState;
    if (error) return fail(error === 'access_denied' ? 'access_denied' : 'oauth_failed');
    if (!code || !state || !expected || !sameString(state, expected)) return fail('state_mismatch');

    let token: string;
    let ghUser: { id: number; login: string; avatar_url: string };
    try {
      const tokenRes = await fetch(GITHUB_TOKEN_URL, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: cfg.githubClientId, client_secret: cfg.githubClientSecret, code, redirect_uri: cfg.callbackUrl }),
        signal: AbortSignal.timeout(10_000),
      });
      const body = (await tokenRes.json()) as { access_token?: string };
      if (!tokenRes.ok || !body.access_token) return fail('oauth_failed');
      token = body.access_token;

      const userRes = await fetch(GITHUB_USER_URL, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'OpenXP' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!userRes.ok) return fail('oauth_failed');
      ghUser = (await userRes.json()) as typeof ghUser;
    } catch {
      return fail('github_unreachable');
    }

    const user = await User.findOneAndUpdate(
      { githubId: ghUser.id },
      {
        $set: {
          login: ghUser.login,
          avatarUrl: ghUser.avatar_url,
          tokenEnc: encryptToken(token, cfg.tokenKey),
          tokenInvalid: false,
          lastLoginAt: new Date(),
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );

    // New session id after sign-in (prevents session fixation)
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = String(user!._id);
      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        res.redirect('/dashboard');
        Promise.resolve(hooks.onSignIn?.(String(user!._id))).catch(() => undefined); // never blocks or breaks sign-in
      });
    });
  });

  router.post('/logout', (req, res, next) => {
    if (!req.session) return res.json({ ok: true });
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie(SESSION_COOKIE);
      res.json({ ok: true });
    });
  });

  return router;
}

/** Best effort: tell GitHub to revoke the token (used when an account is deleted). */
export async function revokeGitHubToken(cfg: AppConfig, token: string): Promise<void> {
  const basic = Buffer.from(`${cfg.githubClientId}:${cfg.githubClientSecret}`).toString('base64');
  await fetch(`https://api.github.com/applications/${cfg.githubClientId}/token`, {
    method: 'DELETE',
    headers: { Authorization: `Basic ${basic}`, Accept: 'application/vnd.github+json', 'User-Agent': 'OpenXP', 'Content-Type': 'application/json' },
    body: JSON.stringify({ access_token: token }),
    signal: AbortSignal.timeout(5_000),
  }).catch(() => undefined);
}
