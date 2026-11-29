import type { Env } from './env.js';

/** Everything the Express app needs, derived from env (tests build one directly). */
export interface AppConfig {
  nodeEnv: string;
  sessionSecret: string;
  tokenKey: Buffer;
  githubClientId: string;
  githubClientSecret: string;
  callbackUrl: string;
  /** Public origin of the app, e.g. http://localhost:5173 (CSRF checks, redirects). */
  appOrigin: string;
  adminIds: number[];
  /** Where "Request Pro" emails go; undefined = requests not open yet. */
  proRequestEmail?: string;
}

/** Turns the validated environment variables into the config object the app runs on. */
export function appConfigFromEnv(env: Env): AppConfig {
  return {
    nodeEnv: env.NODE_ENV,
    sessionSecret: env.SESSION_SECRET,
    tokenKey: Buffer.from(env.TOKEN_ENCRYPTION_KEY, 'base64'),
    githubClientId: env.GITHUB_CLIENT_ID,
    githubClientSecret: env.GITHUB_CLIENT_SECRET,
    callbackUrl: env.GITHUB_CALLBACK_URL,
    appOrigin: env.APP_ORIGIN,
    adminIds: env.ADMIN_GITHUB_IDS,
    proRequestEmail: env.PRO_REQUEST_EMAIL,
  };
}
