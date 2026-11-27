import type { FeedIssue } from './feed'

export interface StarterStep {
  id: 'practice' | 'first-real' | 'level-2'
  title: string
  done: boolean
  url: string | null
}

export interface StarterRepo {
  fullName: string
  url: string
  practice: boolean
  note: string | null
  description: string | null
  stars: number | null
  primaryLanguage: string | null
}

export interface Suggestions {
  top3: FeedIssue[]
  nextUp: {
    basedOn: { repoFullName: string; prNumber: number; prUrl: string; mergedAt: string }
    issue: FeedIssue | null
  } | null
  starterPath: {
    pointsToGo: number
    steps: StarterStep[]
    repos: StarterRepo[]
    starterIssues: FeedIssue[]
  } | null
  weekly: { goal: number; mergedThisWeek: number; weekStartsAt: string }
}
