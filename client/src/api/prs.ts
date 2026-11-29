import type { Tier } from '../types/scoring'
import type { GsocMeter, ProgressStats, PrsList, SyncSummary } from '../types/prs'
import { apiFetch } from './client'

/** The player's pull requests with their points. */
export const fetchPrs = () => apiFetch<PrsList>('/api/prs')
/** Pulls the latest PRs from GitHub and awards XP for new merges. */
export const syncPrs = () => apiFetch<SyncSummary>('/api/prs/sync', { method: 'POST', json: {} })
/** Edits a PR's resume line, or picks the tier for an unclassified merge. */
export const updatePr = (id: string, body: { resumeBullet?: string; tier?: Tier }) => apiFetch<{ id: string }>(`/api/prs/${id}`, { method: 'PATCH', json: body })
/** Claims XP for a commit pushed straight to a repo (no PR), by its GitHub URL. */
export const claimCommit = (commitUrl: string) => apiFetch<{ prId: string }>('/api/prs/claim', { method: 'POST', json: { commitUrl } })
/** The GSoC beginner meter; `refresh` counts again on GitHub. */
export const fetchGsocMeter = (refresh = false) => apiFetch<GsocMeter>(`/api/gsoc-meter${refresh ? '?refresh=true' : ''}`)
/** Streaks, heatmap and weekly totals for the Dashboard. */
export const fetchProgress = () => apiFetch<ProgressStats>('/api/progress')
