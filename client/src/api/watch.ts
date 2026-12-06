import type { SearchStatus } from '../types/search'
import { apiFetch } from './client'

export interface WatchList {
  repos: string[]
  /** How many repos the plan allows (null = unlimited) */
  limit: number | null
  /** The feed/status key of the watched repos' issues */
  searchKey: string
}

export const fetchWatchList = () => apiFetch<WatchList>('/api/watch')
/** Follow a repo: `owner/name` or its GitHub link. */
export const watchRepo = (repo: string) => apiFetch<WatchList>('/api/watch', { method: 'POST', json: { repo } })
export const unwatchRepo = (fullName: string) => apiFetch<WatchList>(`/api/watch/${fullName}`, { method: 'DELETE' })
/** Fetch the watched repos' issues (free while the last fetch is fresh). */
export const refreshWatched = (force = false) => apiFetch<SearchStatus>('/api/watch/refresh', { method: 'POST', json: { force } })
