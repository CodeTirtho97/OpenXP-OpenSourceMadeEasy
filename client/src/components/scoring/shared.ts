import type { LevelsResponse, PreviewRequest, ScoringConfig } from '../../types/scoring'

export const DEFAULT_FORM: PreviewRequest = {
  userLevel: 2,
  issueLevel: 2,
  tier: 'MEDIUM',
  stars: 1000,
  firstInOrg: false,
  mergedInRepo: 0,
  easyInRepoAtLevel: 0,
  docsOnly: false,
  isPractice: false,
  practiceAlreadyScored: false,
}

/** One colour per part of the formula, used everywhere on the page so the parts are easy to follow. */
export const STAGE = {
  base: { text: 'text-level', bg: 'bg-level', soft: 'bg-level-soft', border: 'border-level' },
  repo: { text: 'text-accent', bg: 'bg-accent', soft: 'bg-accent-soft', border: 'border-accent' },
  gap: { text: 'text-warn', bg: 'bg-warn', soft: 'bg-warn-soft', border: 'border-warn' },
  bonus: { text: 'text-success', bg: 'bg-success', soft: 'bg-success-soft', border: 'border-success' },
  limit: { text: 'text-danger', bg: 'bg-danger', soft: 'bg-danger-soft', border: 'border-danger' },
} as const

/** "under 100★", "100–4,999★", "5,000★ and up" */
export function starRange(i: number, all: ScoringConfig['repoMultipliers']): string {
  const m = all[i]
  const lower = i === 0 ? 0 : all[i - 1].maxStarsExclusive!
  if (m.maxStarsExclusive === null) return `${lower.toLocaleString()}★ and up`
  return i === 0 ? `under ${m.maxStarsExclusive.toLocaleString()}★` : `${lower.toLocaleString()}–${(m.maxStarsExclusive - 1).toLocaleString()}★`
}

/** Which repo-size band a star count falls in (mirrors repoMultiplier on the server). */
export const bandIndex = (stars: number, all: ScoringConfig['repoMultipliers']) => {
  const i = all.findIndex((m) => m.maxStarsExclusive === null || stars < m.maxStarsExclusive)
  return i === -1 ? all.length - 1 : i
}

/** Why a PR scored 0, in plain words. */
export function capText(code: string, scoring: LevelsResponse['scoring']): string {
  if (code === 'NOT_MERGED') return 'Only merged PRs earn XP.'
  if (code.startsWith('DOCS_ONLY_ABOVE_LEVEL')) return `Docs-only PRs stop earning XP once you pass Level ${scoring.docsOnlyMaxUserLevel} (they are still tracked).`
  if (code === 'EASY_PER_REPO_CAP') return `Easy tasks stop earning XP after ${scoring.maxEasyPerRepoPerLevel} PRs in the same repo at your level.`
  if (code === 'PRACTICE_REPO_CAP') return 'The practice repo only earns XP once.'
  if (code === 'SELF_MERGED') return 'You merged this PR yourself. XP needs someone else to accept the work.'
  return code
}

/** Star slider: a log scale so 10★ and 50,000★ are both easy to reach. */
export const starsToSlider = (stars: number) => Math.round(Math.log10(Math.max(1, stars + 1)) * 20)
/** Maps a 0–100 slider to a star count on a log scale, rounded to friendly numbers. */
export const sliderToStars = (v: number) => {
  const raw = Math.round(10 ** (v / 20) - 1)
  // Round to friendly numbers
  return raw < 100 ? raw : raw < 1000 ? Math.round(raw / 10) * 10 : Math.round(raw / 100) * 100
}
