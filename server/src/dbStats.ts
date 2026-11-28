import mongoose from 'mongoose';

export const FREE_TIER_MB = 512;
const COLLECTIONS = ['issues', 'repos', 'users', 'claims', 'pullrequests', 'sessions'] as const;

export interface DatabaseSize {
  usedMb: number;
  /** Share of the Atlas free tier (512 MB), 0–100+ */
  pct: number;
  /** Rough document counts (estimatedDocumentCount reads metadata, so it's cheap) */
  counts: Record<(typeof COLLECTIONS)[number], number>;
}

/** How much of the Atlas free tier is used, and roughly how many documents each main collection holds. Null when not connected. */
export async function databaseSize(): Promise<DatabaseSize | null> {
  const db = mongoose.connection.db;
  if (!db || mongoose.connection.readyState !== 1) return null;
  // Ask for bytes: a megabyte scale rounds small databases down to 0
  const stats = (await db.command({ dbStats: 1 })) as { storageSize: number; indexSize: number };
  const usedMb = (stats.storageSize + stats.indexSize) / (1024 * 1024);
  const entries = await Promise.all(COLLECTIONS.map(async (name) => [name, await db.collection(name).estimatedDocumentCount().catch(() => 0)] as const));
  return { usedMb, pct: Math.round((usedMb / FREE_TIER_MB) * 100), counts: Object.fromEntries(entries) as DatabaseSize['counts'] };
}

/** Logs how much of the Atlas free tier (512 MB) is used, and the biggest collections (plan §13.7). */
export async function logDatabaseSize(log: (msg: string) => void = console.info): Promise<void> {
  const size = await databaseSize();
  if (!size) return;
  const counts = Object.entries(size.counts)
    .filter(([, n]) => n)
    .map(([name, n]) => `${name} ${n}`);
  log(`Database: ${size.usedMb.toFixed(2)} MB used (${size.pct}% of the ${FREE_TIER_MB} MB free tier)${counts.length ? ` | ${counts.join(', ')}` : ''}`);
  if (size.pct >= 80) log('Warning: the database is over 80% of the free tier. Consider upgrading or lowering staleIssueDays in cache.json.');
}
