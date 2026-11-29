import type { QueryClient } from '@tanstack/react-query'

/**
 * Keeps the overview data (Dashboard, header, Tracker) current without a page refresh.
 * - Any successful mutation in this tab refreshes these queries (App.tsx wires it to the MutationCache).
 * - Other open tabs hear about it over a BroadcastChannel and refresh too.
 * Only queries on screen refetch straight away; the rest are marked stale and refetch when next shown.
 */
export const OVERVIEW_KEYS = ['me', 'plan', 'suggestions', 'progress', 'prs', 'claims'] as const

const CHANNEL = 'openxp-live'
let channel: BroadcastChannel | null | undefined

function getChannel() {
  if (channel === undefined) channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL)
  return channel
}

/** Marks the overview data stale so what is on screen refetches. */
export function refreshOverview(queryClient: QueryClient) {
  OVERVIEW_KEYS.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))
}

/** Tell the other tabs that the user's data changed (they refresh their overview queries). */
export function announceChange() {
  try {
    getChannel()?.postMessage({ type: 'changed' })
  } catch {
    // A closed channel or an old browser: the other tabs catch up on focus instead
  }
}

/** Refresh this tab whenever another tab announces a change. Returns the unsubscribe function. */
export function listenForChanges(queryClient: QueryClient): () => void {
  const ch = getChannel()
  if (!ch) return () => undefined
  const onMessage = () => refreshOverview(queryClient)
  ch.addEventListener('message', onMessage)
  return () => ch.removeEventListener('message', onMessage)
}
