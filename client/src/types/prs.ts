import type { PointsBreakdown, Tier } from './scoring'

export interface PullRequestSummary {
  id: string
  repoFullName: string
  number: number
  commitSha: string | null
  url: string
  title: string
  state: 'OPEN' | 'CLOSED' | 'MERGED'
  mergedAt: string | null
  reviewState: 'APPROVED' | 'CHANGES_REQUESTED' | null
  pointsAwarded: number
  pointsBreakdown: PointsBreakdown | null
  awarded: boolean
  scoring: { level: number; tier: Tier; userLevel: number; isPractice: boolean } | null
  verified: boolean
  unclassified: boolean
  tierChosen: boolean
  isDocsOnly: boolean
  resumeBullet: string | null
  claimId: string | null
}

export interface PrsList {
  lastSyncAt: string | null
  prs: PullRequestSummary[]
}

export interface SyncSummary {
  checked: number
  merged: { repo: string; number: number; title: string; points: number; leveledUp: boolean }[]
  claimsUpdated: number
  totalPoints: number
  level: number
}

export interface GsocMeter {
  count: number
  threshold: number
  colour: 'green' | 'amber' | 'red'
  fetchedAt: string
  stale: boolean
  note: string
  quotaExceeded?: boolean
}

export interface ProgressStats {
  heatmap: { date: string; count: number; points: number }[]
  dayStreak: number
  weekStreak: number
  mergedThisYear: number
}
