import type { FeedPreview, FeedResponse, Preset, RecheckResult } from '../types/feed'
import { apiFetch } from './client'

/** The level-aware feed. `view` is the view-filter query string (sort, tiers, labels, …). */
export function fetchFeed(searchKey: string, view: URLSearchParams) {
  const q = new URLSearchParams(view)
  q.set('searchKey', searchKey)
  return apiFetch<FeedResponse>(`/api/issues?${q}`)
}

/** A running fetch's funnel and a few raw finds (counts appear as each check finishes). */
export function fetchPreview(searchKey: string, minHealth: string | null) {
  const q = new URLSearchParams({ searchKey })
  if (minHealth !== null) q.set('minHealth', minHealth)
  return apiFetch<FeedPreview>(`/api/issues/preview?${q}`)
}

/** Checks one issue live on GitHub (still open, unassigned, uncontested?); skipped within the cooldown. */
export const recheckIssue = (id: string) => apiFetch<RecheckResult>(`/api/issues/${id}/recheck`)

/** The player's saved filters and how many their plan allows. */
export const fetchPresets = () => apiFetch<{ presets: Preset[]; limit: number | null }>('/api/presets')
/** Saves the current filters under a name. */
export const savePreset = (preset: Preset) => apiFetch<{ presets: Preset[]; limit: number | null }>('/api/presets', { method: 'POST', json: preset })
/** Deletes a saved filter. */
export const deletePreset = (name: string) =>
  apiFetch<{ presets: Preset[]; limit: number | null }>(`/api/presets/${encodeURIComponent(name)}`, { method: 'DELETE' })
