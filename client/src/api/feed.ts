import type { FeedResponse, Preset, RecheckResult } from '../types/feed'
import { apiFetch } from './client'

/** The level-aware feed. `view` is the view-filter query string (sort, tiers, labels, …). */
export function fetchFeed(searchKey: string, view: URLSearchParams) {
  const q = new URLSearchParams(view)
  q.set('searchKey', searchKey)
  return apiFetch<FeedResponse>(`/api/issues?${q}`)
}

export const recheckIssue = (id: string) => apiFetch<RecheckResult>(`/api/issues/${id}/recheck`)

export const fetchPresets = () => apiFetch<{ presets: Preset[]; limit: number | null }>('/api/presets')
export const savePreset = (preset: Preset) => apiFetch<{ presets: Preset[]; limit: number | null }>('/api/presets', { method: 'POST', json: preset })
export const deletePreset = (name: string) =>
  apiFetch<{ presets: Preset[]; limit: number | null }>(`/api/presets/${encodeURIComponent(name)}`, { method: 'DELETE' })
