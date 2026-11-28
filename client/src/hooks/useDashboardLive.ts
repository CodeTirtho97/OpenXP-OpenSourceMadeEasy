import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchMe } from '../api/account'
import { retryUnlessClientError } from '../api/client'
import type { Me } from '../types/user'
import { refreshOverview } from '../utils/liveSync'

/** How often the Dashboard refreshes while it's on screen (paused while the tab is hidden; refetches on focus). */
export const LIVE_MS = 60_000
/** While the sign-in sync is still bringing in PRs, check every few seconds. */
export const SYNCING_MS = 5_000
// Mirrors the server: sign-in syncs PRs in the background unless the last sync is under 6 hours old (server/src/app.ts)
const AUTO_SYNC_MS = 6 * 3600_000
// Stop waiting for it after this long (a failed sync never updates lastPrSyncAt)
const SYNC_WAIT_MS = 2 * 60_000

/** True while the background PR sync that sign-in starts is probably still running. */
export function isSignInSyncRunning(me: Pick<Me, 'lastLoginAt' | 'lastPrSyncAt'>, now = Date.now()) {
  const login = me.lastLoginAt ? Date.parse(me.lastLoginAt) : NaN
  if (Number.isNaN(login) || now - login > SYNC_WAIT_MS) return false
  const synced = me.lastPrSyncAt ? Date.parse(me.lastPrSyncAt) : null
  if (synced !== null && synced >= login) return false // finished
  if (synced !== null && login - synced < AUTO_SYNC_MS) return false // the server skipped it (synced recently)
  return true
}

/**
 * Keeps the Dashboard live: polls the user while it's open (quickly while the sign-in sync runs), and refreshes
 * everything else the moment that sync lands. Changes made on other pages or tabs arrive through utils/liveSync.
 * Returns the refetch interval for the Dashboard's other queries.
 */
export function useDashboardLive(me: Me) {
  const queryClient = useQueryClient()
  const [now, setNow] = useState(() => Date.now())
  const syncing = isSignInSyncRunning(me, now)
  const interval = syncing ? SYNCING_MS : LIVE_MS

  useQuery({ queryKey: ['me'], queryFn: fetchMe, staleTime: 30_000, retry: retryUnlessClientError, refetchInterval: interval })

  // Re-check the clock while waiting, so the wait ends even if nothing changes
  useEffect(() => {
    if (!syncing) return
    const id = setInterval(() => setNow(Date.now()), SYNCING_MS)
    return () => clearInterval(id)
  }, [syncing])

  const wasSyncing = useRef(syncing)
  useEffect(() => {
    if (wasSyncing.current && !syncing) refreshOverview(queryClient)
    wasSyncing.current = syncing
  }, [syncing, queryClient])

  return { syncing, interval }
}
