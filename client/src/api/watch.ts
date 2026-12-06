import { apiFetch } from './client'

export type WatchedPrState = 'OPEN' | 'DRAFT' | 'MERGED' | 'CLOSED'

export interface WatchedPr {
  id: string
  repoFullName: string
  number: number
  url: string
  title: string
  state: WatchedPrState
  /** The Tracker already follows this pull request; its state is shown here too */
  tracked: boolean
  author: string | null
  comments: number
  changedFiles: number | null
  mergedAt: string | null
  prUpdatedAt: string | null
  /** When GitHub was last asked */
  checkedAt: string
  /** GitHub no longer finds it (deleted, or the repo went private) */
  unavailable: boolean
  addedAt: string
}

export interface WatchList {
  prs: WatchedPr[]
  /** How many pull requests the plan allows (null = unlimited) */
  limit: number | null
}

export const fetchWatchList = () => apiFetch<WatchList>('/api/watch')
/** Watch a pull request: its GitHub link, or `owner/name#123`. */
export const watchPr = (link: string) => apiFetch<WatchList>('/api/watch', { method: 'POST', json: { link } })
export const unwatchPr = (id: string) => apiFetch<WatchList>(`/api/watch/${id}`, { method: 'DELETE' })
/** Asks GitHub again about every watched pull request (skips ones checked a moment ago unless forced). */
export const refreshWatchList = (force = false) => apiFetch<WatchList & { checked: number }>('/api/watch/refresh', { method: 'POST', json: { force } })
