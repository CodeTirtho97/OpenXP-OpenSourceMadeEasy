import type { Tier } from '../types/scoring'
import type { GsocMeter, ProgressStats, PrsList, SyncSummary } from '../types/prs'
import { apiFetch } from './client'

export const fetchPrs = () => apiFetch<PrsList>('/api/prs')
export const syncPrs = () => apiFetch<SyncSummary>('/api/prs/sync', { method: 'POST', json: {} })
export const updatePr = (id: string, body: { resumeBullet?: string; tier?: Tier }) => apiFetch<{ id: string }>(`/api/prs/${id}`, { method: 'PATCH', json: body })
export const claimCommit = (commitUrl: string) => apiFetch<{ prId: string }>('/api/prs/claim', { method: 'POST', json: { commitUrl } })
export const fetchGsocMeter = (refresh = false) => apiFetch<GsocMeter>(`/api/gsoc-meter${refresh ? '?refresh=true' : ''}`)
export const fetchProgress = () => apiFetch<ProgressStats>('/api/progress')
