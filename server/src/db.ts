import dns from 'node:dns';
import mongoose from 'mongoose';

const options = { serverSelectionTimeoutMS: 8000 };

function isSrvDnsFailure(err: unknown): boolean {
  const e = err as { code?: string; syscall?: string };
  return e?.syscall === 'querySrv' && (e.code === 'ECONNREFUSED' || e.code === 'ETIMEOUT' || e.code === 'ENOTFOUND');
}

/**
 * Connects to MongoDB. Some local DNS resolvers (VPN/ad-block stubs on 127.0.0.1) refuse SRV lookups,
 * which breaks `mongodb+srv://` Atlas URIs; in that case retry once using public resolvers.
 */
export async function connectDb(uri: string): Promise<void> {
  try {
    await mongoose.connect(uri, options);
  } catch (err) {
    if (!uri.startsWith('mongodb+srv://') || !isSrvDnsFailure(err)) throw err;
    console.warn('System DNS refused the Atlas SRV lookup; retrying with public DNS (1.1.1.1, 8.8.8.8).');
    dns.setServers(['1.1.1.1', '8.8.8.8']);
    await mongoose.connect(uri, options);
  }
}

export function dbStatus(): 'up' | 'down' {
  return mongoose.connection.readyState === 1 ? 'up' : 'down';
}
