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

export interface ClassifierSummary {
  weights: { labels: number; text: number; discussion: number; repoSize: number }
  labelValues: Record<string, number>
  noLabelDefault: number
  maintainerOverrides: Record<string, Tier>
  hardKeywords: string[]
  health: { weights: { recency: number; reply: number; merge: number; community: number }; hideBelow: number; recentDays: number; staleDays: number; staleRecency: number; replyWindowDays: number; unknownReply: number; unknownMerge: number }
}

export interface LevelsResponse {
  levels: {
    levels: LevelConfig[]
    taskExamples: Record<string, Record<Tier, string>>
  }
  scoring: ScoringConfig
  classifier: ClassifierSummary
}

export interface ClassifyRequest {
  labels: string[]
  body: string
  commentsCount: number
  stars: number
  contributorsCount: number | null
  isPractice?: boolean
}

/** The real classifier's answer, step by step (POST /api/classify/preview). */
export interface ClassifyResponse {
  labels: string[]
  parts: { labels: number; text: number; discussion: number; repoSize: number }
  complexity: number
  score: number
  slot: number
  level: number
  tier: Tier
  source: 'AUTO' | 'MAINTAINER'
  isDocsOnly: boolean
  basePoints: number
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
