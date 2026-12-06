export type PlanName = 'free' | 'pro' | 'admin'

export interface Progress {
  level: number
  name: string
  nextLevel: number | null
  nextName: string | null
  pointsNeeded: number
  percent: number
}

export interface Me {
  id: string
  githubId: number
  login: string
  avatarUrl: string
  plan: PlanName
  isAdmin: boolean
  planExpiresAt: string | null
  preferredLangs: string[]
  /** Frameworks and tools (server ids, e.g. react, Dockerfile) */
  preferredTech?: string[]
  /** Kinds of work: docs | bugs | features | tests | cleanup */
  preferredWork?: string[]
  weeklyGoal: number
  totalPoints: number
  level: number
  progress: Progress
  createdAt: string
  lastLoginAt: string | null
  lastPrSyncAt?: string | null
  onboarding?: { languages: boolean; searched: boolean; claimed: boolean; done: boolean; dismissed: boolean }
}

export interface PlanLimits {
  freshFetchesPerDay: number | null
  maxLanguagesPerSearch: number | null
  maxActiveClaims: number | null
  maxSavedPresets: number | null
  maxWatchedRepos: number | null
  prSyncsPerDay: number | null
  gsocRefreshesPerDay: number | null
  resumeFormats: ('md' | 'tex')[]
  apiRequestsPerMinute: number
}

export interface PlanInfo {
  plan: PlanName
  limits: PlanLimits
  usage: { freshFetches: number; prSyncs: number; gsocRefreshes: number }
  resetsAt: string
}

export interface AdminUser {
  githubId: number
  login: string
  avatarUrl: string
  plan: PlanName
  storedPlan: 'free' | 'pro'
  planExpiresAt: string | null
  level: number
  totalPoints: number
  createdAt: string
  lastLoginAt: string | null
  lastPrSyncAt: string | null
  /** False when the player's GitHub access was revoked or expired (they must sign in again) */
  githubAccessOk: boolean
  merges: number
  openClaims: number
  usageToday: { freshFetches: number; prSyncs: number; gsocRefreshes: number }
}
