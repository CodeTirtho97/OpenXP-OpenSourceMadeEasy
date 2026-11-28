import type { Tier } from './scoring'

export type SortKey = 'recommended' | 'points' | 'newest' | 'active' | 'reply' | 'mergeRate' | 'competition' | 'stars'

export interface FeedIssue {
  id: string
  repoId: string | null
  number: number
  title: string
  url: string
  labels: string[]
  level: number
  tier: Tier
  basePoints: number
  effectivePoints: number
  multiplier: number
  belowLevel: boolean
  difficultySource: 'AUTO' | 'MAINTAINER'
  isDocsOnly: boolean
  locked: boolean
  unlocksAt: number | null
  fit: number
  whyChips: string[]
  commentsCount: number
  claimComments: number
  linkedPrAttempts: number
  isAssigned: boolean
  reactionsCount: number
  authorAssociation: string | null
  milestone: string | null
  createdAtGh: string
  lastCheckedAt: string | null
  /** Your claim on this issue, if any (only present when the feed includes claimed issues). */
  claimState?: import('./claims').ClaimState | null
  repo: {
    fullName: string
    url: string | null
    stars: number
    forks: number
    license: string | null
    primaryLanguage: string | null
    topLanguages: string[]
    detectedTech: string[]
    pushedAt: string | null
    /** null until the repo's stats are fetched */
    health: number | null
    mergeRate: number | null
    medianReplyHours: number | null
    hasContributing: boolean
    hasCoc: boolean
    hasCi: boolean
    aiPolicy: 'NONE' | 'MENTIONED' | 'UNKNOWN'
    isPractice: boolean
    contributingUrl: string | null
    /** Facts about the repo for the card's Details (null when the repo record isn't available) */
    about?: { description: string | null; contributorsCount: number | null; openIssuesCount: number | null; topics: string[]; homepage: string | null; createdAtGh: string | null } | null
  }
}

export interface Facet {
  value: string
  count: number
}

export type WidenSuggestion = 'minStars' | 'languages' | 'showEasier' | 'showLowHealth' | 'clearFilters'

export interface FeedResponse {
  issues: FeedIssue[]
  total: number
  page: number
  size: number
  userLevel: number
  truncated: boolean
  widenSuggestions: WidenSuggestion[]
  facets: { labels: Facet[]; licenses: Facet[]; tech: Facet[]; languages: Facet[] }
}

export interface RecheckResult {
  id: string
  state: 'open' | 'closed'
  isAssigned: boolean
  linkedPrAttempts: number
  claimComments: number
  lastCheckedAt: string
  rechecked: boolean
}

export interface Preset {
  name: string
  query: string
}
