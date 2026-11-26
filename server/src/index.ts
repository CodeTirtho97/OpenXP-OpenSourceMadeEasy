import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from './env.js';
import { connectDb } from './db.js';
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
await connectDb(env.MONGODB_URI);

const github = createGitHubClient({ token: env.GITHUB_TOKEN });
const user = await bootstrapUser(github.octokit);
console.log(`signed in as ${user?.login}`);

const app = createApp({ clientDist: path.resolve(here, '../../client/dist'), appPassword: env.APP_PASSWORD });
app.listen(env.PORT, () => console.log(`OpenXP server listening on :${env.PORT}`));
