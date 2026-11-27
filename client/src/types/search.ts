import type { Tier } from './scoring'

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
  stale?: boolean
  quota?: { used: number; limit: number | null; resetsAt: string }
}

export interface IssueSummary {
  id: string
  number: number
  title: string
  url: string
  state: 'open' | 'closed'
  labels: string[]
  level: number
  tier: Tier
  basePoints: number
  difficultySource: 'AUTO' | 'MAINTAINER'
  isDocsOnly: boolean
  commentsCount: number
  claimComments: number
  linkedPrAttempts: number
  isAssigned: boolean
  createdAtGh: string
  lastCheckedAt: string
  /** health is null until the repo's stats have been fetched */
  repo: { fullName: string; stars: number; health: number | null; primaryLanguage: string | null; isPractice: boolean }
}

export interface IssuesPage {
  issues: IssueSummary[]
  total: number
  page: number
  pageSize: number
}
