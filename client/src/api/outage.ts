import { ApiError } from './client'

/**
 * Which link in the chain broke:
 * - offline: the player's own device has no network
 * - server-down: the OpenXP server isn't answering (restarting, crashed, a proxy in front of it gave up)
 * - db-down: the server is up but can't reach the database (`DB_UNAVAILABLE`)
 * - server-error: the server answered with an unexpected 500 (`SERVER_ERROR`, carries a request id)
 * - crash: the page itself threw while rendering
 */
export type OutageKind = 'offline' | 'server-down' | 'db-down' | 'server-error' | 'crash'

export type Outage = { kind: OutageKind; requestId?: string; detail?: string }

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/** Turns anything thrown (a failed fetch, an ApiError, a render error) into the outage to show. */
export function classifyError(error: unknown): Outage {
  if (isOffline()) return { kind: 'offline' }
  if (error instanceof ApiError) {
    if (error.code === 'DB_UNAVAILABLE') return { kind: 'db-down' }
    if (error.code === 'SERVER_ERROR')
      return { kind: 'server-error', requestId: typeof error.body.requestId === 'string' ? error.body.requestId : undefined }
    // A 5xx without our JSON body came from something in front of the server (dev proxy, host load balancer)
    if (error.status >= 500) return { kind: error.code === 'UNKNOWN' ? 'server-down' : 'server-error' }
    return { kind: 'server-error', detail: error.message }
  }
  // fetch rejects with a TypeError when the server can't be reached at all
  if (error instanceof TypeError && /fetch|network|load failed/i.test(error.message)) return { kind: 'server-down' }
  return { kind: 'crash', detail: error instanceof Error ? error.message : undefined }
}

/** Outages that fix themselves once the server, database or network comes back, so the screen can watch for it. */
export const recovers = (kind: OutageKind) => kind === 'offline' || kind === 'server-down' || kind === 'db-down'

/** Asks /api/health whether the piece that broke is back. */
export async function isBackUp(kind: OutageKind): Promise<boolean> {
  if (kind === 'offline') return !isOffline()
  try {
    const res = await fetch('/api/health', { cache: 'no-store' })
    if (!res.ok) return false
    const body = (await res.json()) as { ok?: boolean; db?: string }
    return kind === 'db-down' ? body.db === 'up' : Boolean(body.ok)
  } catch {
    return false
  }
}
