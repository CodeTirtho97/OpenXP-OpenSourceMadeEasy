import type { Tier } from './scoring'

export type ClaimState = 'WATCHING' | 'COMMENTED' | 'ASSIGNED' | 'PR_OPEN' | 'CHANGES_REQUESTED' | 'MERGED' | 'CLOSED'

export const CLAIM_COLUMNS: { state: ClaimState; title: string; hint: string }[] = [
  { state: 'WATCHING', title: 'Watching', hint: 'Saved for later' },
  { state: 'COMMENTED', title: 'Commented', hint: 'You asked to work on it' },
  { state: 'ASSIGNED', title: 'Assigned', hint: 'A maintainer gave it to you' },
  { state: 'PR_OPEN', title: 'PR open', hint: 'Waiting for review' },
  { state: 'CHANGES_REQUESTED', title: 'Changes requested', hint: 'Update your PR' },
  { state: 'MERGED', title: 'Merged', hint: 'XP earned' },
  { state: 'CLOSED', title: 'Closed', hint: 'Not merged' },
]

/** States you move by hand; the others follow your pull request automatically. */
export const MANUAL_STATES: ClaimState[] = ['WATCHING', 'COMMENTED', 'ASSIGNED']

/** Proof of each step, read from GitHub (server tracker/claimCheck.ts). */
export interface ClaimEvidence {
  asked: { at: string; url: string } | null
  goAhead: { kind: 'assigned'; at: string | null } | { kind: 'reply'; at: string; url: string; by: string } | null
  pr: {
    repo: string
    number: number
    url: string
    state: 'OPEN' | 'CLOSED' | 'MERGED'
    review: 'APPROVED' | 'CHANGES_REQUESTED' | 'WAITING' | null
    checks: 'passing' | 'failing' | 'running' | null
    additions: number
    deletions: number
    files: number
  } | null
  issueOpen: boolean
  checkedAt: string
}

export interface Claim {
  id: string
  issueId: string
  state: ClaimState
  locked: { level: number; tier: Tier; basePoints: number; userLevel: number }
  issue: { title: string; url: string; repoFullName: string; number: number; stars?: number }
  expectedPoints: number
  multiplier: number
  live: {
    state: 'open' | 'closed'
    isAssigned: boolean
    linkedPrAttempts: number
    claimComments: number
    lastCheckedAt: string | null
    health: number | null
    /** How long this repo's maintainers usually take to reply, in hours */
    replyHours?: number | null
  } | null
  /** by: 'claim' (the Claim button), 'you' (by hand), 'check' (GitHub evidence), 'sync' (PR sync) */
  history: { state: ClaimState; at: string; by?: 'claim' | 'you' | 'check' | 'sync' }[]
  /** What GitHub shows for each step; null until the first check */
  evidence?: ClaimEvidence | null
  pr: {
    url: string
    number: number
    title: string
    state: 'OPEN' | 'CLOSED' | 'MERGED'
    reviewState: string | null
    pointsAwarded: number
    pointsBreakdown: import('./scoring').PointsBreakdown | null
    awarded: boolean
    verified: boolean
    /** The PR says "Fixes #N", so the issue closes when it merges */
    closesIssue?: boolean
  } | null
  createdAt: string
  updatedAt: string
}

export interface ClaimsList {
  claims: Claim[]
  active: number
  limit: number | null
}
