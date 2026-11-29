import dns from 'node:dns';
import mongoose from 'mongoose';

const options = { serverSelectionTimeoutMS: 8000 };

function isSrvDnsFailure(err: unknown): boolean {
  const e = err as { code?: string; syscall?: string };
  return e?.syscall === 'querySrv' && (e.code === 'ECONNREFUSED' || e.code === 'ETIMEOUT' || e.code === 'ENOTFOUND');
}

/**
 * Connects to MongoDB. Some local DNS resolvers (VPN/ad-block stubs on 127.0.0.1) refuse SRV lookups,
 * which breaks `mongodb+srv://` Atlas URIs; in that case quietly retry once using public resolvers.
 */
export async function connectDb(uri: string): Promise<void> {
  try {
    await mongoose.connect(uri, options);
  } catch (err) {
    if (!uri.startsWith('mongodb+srv://') || !isSrvDnsFailure(err)) throw err;
    dns.setServers(['1.1.1.1', '8.8.8.8']);
    await mongoose.connect(uri, options);
  }
}

/** A one-line, human explanation of why the database connection failed (never includes the URI). */
export function describeDbError(err: unknown): string {
  const text = JSON.stringify(err, (_k, v) => (v instanceof Map ? [...v.values()] : v)) + String((err as Error)?.message ?? '');
  if (/alert internal error|ERR_SSL_TLSV1_ALERT|whitelist|IP address/i.test(text))
    return "Atlas refused the connection. Your current IP address is probably not on the Atlas Network Access list (it can change when your internet provider assigns a new one). Add it in Atlas → Network Access → Add IP Address.";
  if (/bad auth|Authentication failed|auth failed/i.test(text))
    return 'Atlas rejected the username or password in MONGODB_URI. Check the database user in Atlas → Database Access.';
  if (/ENOTFOUND|querySrv|getaddrinfo/i.test(text)) return 'Could not find the database host. Check your internet connection and the host in MONGODB_URI.';
  if (/ECONNREFUSED/i.test(text)) return 'Nothing is listening at the database address. If you use a local mongod, make sure it is running.';
  return `Could not connect to the database (${(err as Error)?.name ?? 'unknown error'}).`;
}

/**
 * Keeps trying to connect without crashing the server. Logs one clear line on the first failure
 * (and again only if the reason changes), then retries quietly until it succeeds.
 */
export async function connectDbWithRetry(
  uri: string,
  { retryMs = 15000, log = console.error }: { retryMs?: number; log?: (msg: string) => void } = {},
): Promise<void> {
  let lastMessage = '';
  for (;;) {
    try {
      await connectDb(uri);
      if (lastMessage) log('Database connected.');
      return;
    } catch (err) {
      const message = describeDbError(err);
      if (message !== lastMessage) log(`Database unavailable: ${message} Retrying every ${Math.round(retryMs / 1000)}s…`);
      lastMessage = message;
      await mongoose.disconnect().catch(() => undefined);
      await new Promise((r) => setTimeout(r, retryMs));
    }
  }
}

/** Whether MongoDB is connected right now ('up') or not ('down'). */
export function dbStatus(): 'up' | 'down' {
  return mongoose.connection.readyState === 1 ? 'up' : 'down';
}
