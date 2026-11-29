import { useMemo } from 'react'
import { useSearchParams } from 'react-router'

/**
 * View filters live in the URL next to the search filters (languages, minStars, topics). A few keys
 * are renamed in the URL so they don't clash with the search's own: URL key → API key.
 */
const URL_TO_API: Record<string, string> = {
  sort: 'sort',
  dir: 'dir',
  page: 'page',
  tiers: 'tiers',
  levels: 'levels',
  labels: 'labels',
  licenses: 'licenses',
  tech: 'tech',
  work: 'work',
  aiPolicy: 'aiPolicy',
  minPoints: 'minPoints',
  starsMin: 'minStars',
  starsMax: 'maxStars',
  repoLang: 'languages',
  pushedWithinDays: 'pushedWithinDays',
  maxReplyHours: 'maxReplyHours',
  minMergeRate: 'minMergeRate',
  maxIssueAgeDays: 'maxIssueAgeDays',
  maxComments: 'maxComments',
  hasContributing: 'hasContributing',
  showEasier: 'showEasier',
  minHealth: 'minHealth',
  showLowHealth: 'showLowHealth',
  unassignedNoPr: 'unassignedNoPr',
  showClaimed: 'showClaimed',
}
export const VIEW_KEYS = Object.keys(URL_TO_API)

/** Explore's filters, kept in the URL: reads them, maps them for the API and updates them. */
export function useViewParams() {
  const [params, setParams] = useSearchParams()

  /** View filters only, in URL form, without the page (for presets and recent filters). */
  const viewQuery = useMemo(() => {
    const q = new URLSearchParams()
    for (const k of VIEW_KEYS) if (k !== 'page' && params.get(k) !== null) q.set(k, params.get(k)!)
    return q.toString()
  }, [params])

  /** What the feed API expects. */
  const apiParams = useMemo(() => {
    const q = new URLSearchParams()
    for (const [urlKey, apiKey] of Object.entries(URL_TO_API)) {
      const v = params.get(urlKey)
      if (v !== null && v !== '') q.set(apiKey, v)
    }
    return q
  }, [params])

  const update = (fn: (p: URLSearchParams) => void, keepPage = false) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        fn(next)
        if (!keepPage) next.delete('page')
        return next
      },
      { replace: true },
    )

  return {
    get: (key: string) => params.get(key),
    getList: (key: string) => (params.get(key) ?? '').split(',').filter(Boolean),
    set: (key: string, value: string | null) => update((p) => (value === null || value === '' ? p.delete(key) : p.set(key, value))),
    /** Several keys in one URL update (separate set() calls in a row would overwrite each other) */
    setMany: (values: Record<string, string | null>) => update((p) => Object.entries(values).forEach(([key, value]) => (value === null || value === '' ? p.delete(key) : p.set(key, value)))),
    toggleInList: (key: string, value: string) =>
      update((p) => {
        const list = (p.get(key) ?? '').split(',').filter(Boolean)
        const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
        if (next.length) p.set(key, next.join(','))
        else p.delete(key)
      }),
    setPage: (page: number) => update((p) => (page > 1 ? p.set('page', String(page)) : p.delete('page')), true),
    clearView: () => update((p) => VIEW_KEYS.forEach((k) => p.delete(k))),
    /** Replaces all view filters with those in a saved query string. */
    applyView: (query: string) =>
      update((p) => {
        VIEW_KEYS.forEach((k) => p.delete(k))
        new URLSearchParams(query).forEach((v, k) => VIEW_KEYS.includes(k) && p.set(k, v))
      }),
    page: Math.max(1, Number(params.get('page')) || 1),
    viewQuery,
    apiParams,
  }
}

export type ViewParams = ReturnType<typeof useViewParams>
