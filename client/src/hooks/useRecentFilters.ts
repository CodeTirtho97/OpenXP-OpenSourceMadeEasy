import { useEffect } from 'react'

const RECENT_KEY = 'openxp.recentFilters'
export const MAX_RECENT = 5

// localStorage can be missing or throw (private mode, blocked storage): never let that break the page
export function readRecentFilters(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, MAX_RECENT) : []
  } catch {
    return []
  }
}

function writeRecentFilters(list: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    /* ignore */
  }
}

/**
 * Remembers the last few filter combinations used on Explore (this browser), newest first. Runs at page level, so
 * every change counts, whether it was made in the results bar or the "All filters" window.
 */
export function useRecordRecentFilters(viewQuery: string) {
  useEffect(() => {
    if (!viewQuery) return
    writeRecentFilters([viewQuery, ...readRecentFilters().filter((q) => q !== viewQuery)].slice(0, MAX_RECENT))
  }, [viewQuery])
}
