import type { SearchFilters, SearchStatus } from '../types/search'
import { apiFetch } from './client'

export const startSearch = (filters: SearchFilters, force = false) =>
  apiFetch<SearchStatus>('/api/search', { method: 'POST', json: { ...filters, force } })

/** Status of a search by its filters. Never starts a fetch, never costs quota. */
export function fetchSearchStatus(f: SearchFilters) {
  const q = new URLSearchParams({ languages: f.languages.join(','), minStars: String(f.minStars) })
  if (f.topics.length) q.set('topics', f.topics.join(','))
  return apiFetch<SearchStatus>(`/api/search/status?${q}`)
}
