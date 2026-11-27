import mongoose from 'mongoose';

const FREE_TIER_MB = 512;

/** Logs how much of the Atlas free tier (512 MB) is used, and the biggest collections (plan §13.7). */
export async function logDatabaseSize(log: (msg: string) => void = console.info): Promise<void> {
  const db = mongoose.connection.db;
  if (!db) return;
  // Ask for bytes: a megabyte scale rounds small databases down to 0
  const stats = (await db.command({ dbStats: 1 })) as { storageSize: number; indexSize: number };
  const usedMb = (stats.storageSize + stats.indexSize) / (1024 * 1024);
  const counts: string[] = [];
  for (const name of ['issues', 'repos', 'users', 'claims', 'pullrequests', 'sessions']) {
    const n = await db.collection(name).estimatedDocumentCount().catch(() => 0);
    if (n) counts.push(`${name} ${n}`);
  }
  const pct = Math.round((usedMb / FREE_TIER_MB) * 100);
  log(`Database: ${usedMb.toFixed(2)} MB used (${pct}% of the ${FREE_TIER_MB} MB free tier)${counts.length ? ` · ${counts.join(', ')}` : ''}`);
  if (pct >= 80) log('Warning: the database is over 80% of the free tier. Consider upgrading or lowering staleIssueDays in cache.json.');
}
