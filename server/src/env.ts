import { z } from 'zod';

const base64Key32 = z
  .string()
  .min(1)
  .refine((v) => Buffer.from(v, 'base64').length === 32, { message: 'must be 32 random bytes, base64-encoded (see .env.example)' });

const schema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.string().default('development'),
  MONGODB_URI: z.string().min(1),
  SESSION_SECRET: z.string().min(32, 'must be at least 32 characters (see .env.example)'),
  TOKEN_ENCRYPTION_KEY: base64Key32,
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),
  GITHUB_CALLBACK_URL: z.url(),
  APP_ORIGIN: z.url().transform((u) => u.replace(/\/+$/, '')),
  ADMIN_GITHUB_IDS: z.string().default('').transform(parseAdminIds),
  /** Only used by `npm run calibrate`; the app itself uses each user's own OAuth token. */
  GITHUB_TOKEN: z.string().optional(),
});

/** "123, 456,,junk" → [123, 456]. Anything that isn't a positive integer is ignored. */
export function parseAdminIds(raw: string): number[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^\d+$/.test(s))
    .map(Number)
    .filter((n) => n > 0);
}

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment variables:\n${problems}\nSee .env.example`);
  }
  return result.data;
}
