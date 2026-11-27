import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from './env.js';
import { connectDbWithRetry } from './db.js';
import { createApp } from './app.js';
import { createGitHubClient } from './github/client.js';
import { bootstrapUser } from './auth/currentUser.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// Local dev: load the repo-root .env. In production the host provides real env vars.
try {
  process.loadEnvFile(path.resolve(here, '../../.env'));
} catch {
  /* no .env file; rely on the environment */
}

const env = parseEnv(process.env);

// Start serving right away, so /api/health and the public pages work even while the database is down.
const app = createApp({ clientDist: path.resolve(here, '../../client/dist'), appPassword: env.APP_PASSWORD });
app.listen(env.PORT, () => console.log(`OpenXP server listening on :${env.PORT}`));

await connectDbWithRetry(env.MONGODB_URI);
try {
  const user = await bootstrapUser(createGitHubClient({ token: env.GITHUB_TOKEN }).octokit);
  console.log(`signed in as ${user?.login}`);
} catch (err) {
  console.error(`GitHub sign-in failed: ${(err as Error).message}`);
}
