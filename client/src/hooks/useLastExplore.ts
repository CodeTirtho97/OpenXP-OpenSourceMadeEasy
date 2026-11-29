import { useEffect } from 'react'

// The last Explore search and view (its URL query), per player, so leaving Explore and coming back keeps the list
const KEY = 'openxp:explore:last'

// localStorage can be missing or throw (private mode, blocked storage): never let that break the page
/** The query string of this player's last Explore search, e.g. "?languages=go&minStars=100&tiers=EASY". */
export function readLastExplore(userId: string): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { user?: string; search?: string } | null
    return saved?.user === userId && typeof saved.search === 'string' && saved.search.startsWith('?') ? saved.search : null
  } catch {
    return null
  }
}

/** Remembers the current Explore query while it holds a search (no languages means nothing to come back to). */
export function useRememberExplore(userId: string | undefined, search: string) {
  useEffect(() => {
    if (!userId || !new URLSearchParams(search).get('languages')) return
    try {
      localStorage.setItem(KEY, JSON.stringify({ user: userId, search }))
    } catch {
      /* storage unavailable: coming back just starts fresh */
    }
  }, [userId, search])
}
