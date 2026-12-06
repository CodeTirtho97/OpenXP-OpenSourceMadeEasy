import type { LevelsResponse } from './types/scoring'

/** A trimmed copy of the server's /api/config/levels response, for component tests. */
export const levelsFixture: LevelsResponse = {
  levels: {
    levels: [
      { level: 1, name: 'Rookie', minPoints: 0, points: { EASY: 10, MEDIUM: 20, HARD: 40 } },
      { level: 2, name: 'Explorer', minPoints: 100, points: { EASY: 20, MEDIUM: 40, HARD: 70 } },
      { level: 3, name: 'Fixer', minPoints: 300, points: { EASY: 50, MEDIUM: 80, HARD: 120 } },
    ],
    taskExamples: {
      '1': { EASY: 'PR to a practice repo', MEDIUM: 'Fix a typo', HARD: 'Add a README section' },
      '2': { EASY: 'Fix a docstring', MEDIUM: 'Add a unit test', HARD: 'Fix a flaky test' },
      '3': { EASY: 'One-file bug fix', MEDIUM: 'Bug fix across files', HARD: 'Fix an unlabelled bug' },
    },
  },
  scoring: {
    repoMultipliers: [
      { maxStarsExclusive: 100, multiplier: 0.5 },
      { maxStarsExclusive: 5000, multiplier: 1 },
      { maxStarsExclusive: null, multiplier: 1.5 },
    ],
    belowLevelFactor: 0.5,
    docsOnlyMaxUserLevel: 2,
    maxEasyPerRepoPerLevel: 3,
    practiceRepoPoints: 10,
    practiceRepoMaxScored: 1,
    bonusFirstPrInNewOrg: 25,
    bonusRepeatRepoFactor: 1,
  },
  classifier: {
    weights: { labels: 0.4, text: 0.3, discussion: 0.15, repoSize: 0.15 },
    labelValues: { typo: 0, docs: 5, 'good-first-issue': 15, bug: 45, enhancement: 65, security: 90 },
    noLabelDefault: 50,
    maintainerOverrides: { 'difficulty-easy': 'EASY', 'size-s': 'EASY', 'size-l': 'HARD' },
    hardKeywords: ['race condition', 'memory leak'],
    health: { weights: { recency: 0.3, reply: 0.25, merge: 0.25, community: 0.2 }, hideBelow: 30, recentDays: 30, staleDays: 90, staleRecency: 0.5, replyWindowDays: 14, unknownReply: 0.3, unknownMerge: 0.3 },
  },
}

/** A plans response (GET /api/config/plans). */
export const plansFixture = {
  free: { freshFetchesPerDay: 10, maxLanguagesPerSearch: 2, maxActiveClaims: 5, maxSavedPresets: 0, maxWatchedRepos: 3, prSyncsPerDay: 3, gsocRefreshesPerDay: 1, resumeFormats: ['md', 'tex'], apiRequestsPerMinute: 60 },
  pro: { freshFetchesPerDay: 100, maxLanguagesPerSearch: 10, maxActiveClaims: null, maxSavedPresets: 20, maxWatchedRepos: 20, prSyncsPerDay: 50, gsocRefreshesPerDay: 20, resumeFormats: ['md', 'tex'], apiRequestsPerMinute: 180 },
  requestEmail: 'pro-requests@example.com' as string | null,
}
