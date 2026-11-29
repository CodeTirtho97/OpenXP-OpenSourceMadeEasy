import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { parseEnv } from './env.js';
import { appConfigFromEnv } from './appConfig.js';
import { connectDbWithRetry } from './db.js';
import { createApp, version } from './app.js';
import { resetOrphanedJobs } from './fetch/searchService.js';
import { Issue } from './models/Issue.js';
import { logDatabaseSize } from './dbStats.js';
import { recordEvent, shortStack } from './monitor/events.js';
import { startMonitor } from './monitor/heartbeat.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// Local dev: load the repo-root .env. In production the host provides real env vars.
try {
  process.loadEnvFile(path.resolve(here, '../../.env'));
} catch {
  /* no .env file; rely on the environment */
}

const env = parseEnv(process.env);

// A forgotten .catch() somewhere shouldn't vanish silently: log it and keep it for the control center
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
  recordEvent({ kind: 'error', message: `Unhandled promise rejection: ${(reason as Error)?.message ?? String(reason)}`, source: 'process', detail: shortStack(reason) });
});

// Start serving right away, so /api/health and the public pages work even while the database is down.
const app = createApp({ config: appConfigFromEnv(env), clientDist: path.resolve(here, '../../client/dist') });
const server = app.listen(env.PORT, () => console.log(`OpenXP server listening on :${env.PORT}`));

// Hosts send SIGTERM on every deploy/restart: finish in-flight requests, close the database, then exit.
// Interrupted fetch jobs are marked failed at the next start (resetOrphanedJobs below).
let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    console.info(`${signal} received, shutting down…`);
    setTimeout(() => process.exit(1), 10_000).unref(); // don't hang forever on a stuck connection
    server.close(() => {
      mongoose
        .disconnect()
        .catch(() => undefined)
        .finally(() => process.exit(0));
    });
    server.closeIdleConnections();
  });
}

await connectDbWithRetry(env.MONGODB_URI);
const orphaned = await resetOrphanedJobs();
if (orphaned) console.info(`Marked ${orphaned} interrupted fetch job(s) as failed.`);
// Drop Issue indexes the schema no longer declares (Mongoose creates new indexes but never removes old ones)
await Issue.syncIndexes()
  .then((dropped) => dropped.length && console.info(`Dropped unused issue indexes: ${dropped.join(', ')}`))
  .catch((err) => console.error('Issue index sync failed:', (err as Error).message));
await logDatabaseSize().catch(() => undefined);
// Heartbeat, downtime detection and the daily report (see src/monitor/)
await startMonitor(version).catch((err) => console.error('Monitor failed to start:', (err as Error).message));
