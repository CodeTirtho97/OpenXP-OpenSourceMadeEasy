export interface SearchFilters {
  languages: string[]
  minStars: number
  topics: string[]
}

export type SearchState = 'NONE' | 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED'

export interface SearchStatus {
  searchKey: string
  status: SearchState
  step?: string
  fetchedAt: string | null
  error: string | null
  hasResults: boolean
  counts?: { repos?: number; issues?: number; searchCalls?: number } | null
  /** Running this search now costs no quota (fresh shared results, or a fetch already running) */
  /** How long the last finished scan took */
  durationMs?: number | null
  free?: boolean
  stale?: boolean
  quota?: { used: number; limit: number | null; resetsAt: string }
}
