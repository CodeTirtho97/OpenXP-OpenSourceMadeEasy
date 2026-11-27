import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from './env.js';
import { appConfigFromEnv } from './appConfig.js';
import { connectDbWithRetry } from './db.js';
import { createApp } from './app.js';
import { resetOrphanedJobs } from './fetch/searchService.js';
import { logDatabaseSize } from './dbStats.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// Local dev: load the repo-root .env. In production the host provides real env vars.
try {
  process.loadEnvFile(path.resolve(here, '../../.env'));
} catch {
  /* no .env file; rely on the environment */
}

const env = parseEnv(process.env);

// Start serving right away, so /api/health and the public pages work even while the database is down.
const app = createApp({ config: appConfigFromEnv(env), clientDist: path.resolve(here, '../../client/dist') });
app.listen(env.PORT, () => console.log(`OpenXP server listening on :${env.PORT}`));

await connectDbWithRetry(env.MONGODB_URI);
const orphaned = await resetOrphanedJobs();
if (orphaned) console.info(`Marked ${orphaned} interrupted fetch job(s) as failed.`);
await logDatabaseSize().catch(() => undefined);
