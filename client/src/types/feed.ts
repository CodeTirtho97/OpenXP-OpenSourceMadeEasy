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
  /** That claim's id (for undoing it from the card) */
  claimId?: string | null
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
  /** The repo-health floor in use, and how many matches it hides */
  minHealth: number
  lowHealthHidden: number
  widenSuggestions: WidenSuggestion[]
  /** Values in this search's results with counts (work: kinds of work, "other" included) */
  facets: { labels: Facet[]; licenses: Facet[]; tech: Facet[]; languages: Facet[]; work?: Facet[] }
}

/** A running fetch: issues left after each check (null until it has run), and a few raw, unchecked finds. */
export interface FeedPreview {
  step: string
  /** Repos the scan kept (null until the repo search is done) */
  repos: number | null
  /** What the repo search saw: GitHub's match count (a floor) and repos read; the activity window it asked for */
  scan: { reposOnGitHub: number | null; reposSeen: number | null; pushedWithinDays: number }
  funnel: { found: number | null; healthy: number | null; open: number | null; atLevel: number | null }
  minHealth: number
  samples: { id: string; number: number; title: string; repo: string; language: string | null; labels: string[] }[]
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
