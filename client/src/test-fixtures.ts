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
}
