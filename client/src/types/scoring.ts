export type Tier = 'EASY' | 'MEDIUM' | 'HARD'

export const TIERS: Tier[] = ['EASY', 'MEDIUM', 'HARD']

export const TIER_LABEL: Record<Tier, string> = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' }

export interface LevelConfig {
  level: number
  name: string
  minPoints: number
  points: Record<Tier, number>
}

export interface ScoringConfig {
  repoMultipliers: { maxStarsExclusive: number | null; multiplier: number }[]
  belowLevelFactor: number
  docsOnlyMaxUserLevel: number
  maxEasyPerRepoPerLevel: number
  practiceRepoPoints: number
  practiceRepoMaxScored: number
  bonusFirstPrInNewOrg: number
  bonusRepeatRepoFactor: number
}

export interface LevelsResponse {
  levels: {
    levels: LevelConfig[]
    taskExamples: Record<string, Record<Tier, string>>
  }
  scoring: ScoringConfig
}

export interface PreviewRequest {
  userLevel: number
  issueLevel: number
  tier: Tier
  stars: number
  firstInOrg: boolean
  mergedInRepo: number
  easyInRepoAtLevel: number
  docsOnly: boolean
  isPractice: boolean
  practiceAlreadyScored: boolean
}

export interface PointsBreakdown {
  base: number
  multiplier: number
  belowLevel: boolean
  belowLevelFactor: number
  bonuses: { name: string; points: number }[]
  capsApplied: string[]
}

export interface PreviewResponse {
  points: number
  breakdown: PointsBreakdown
}
