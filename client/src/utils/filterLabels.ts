import { TIER_LABEL, type Tier } from '../types/scoring'
import { OTHER_WORK, WORK_KINDS, techName } from './stack'

/** The repo-health floors a player can pick (minHealth); 30 is the default, so it's left out of the URL. */
export const HEALTH_LEVELS = [
  { value: '0', name: 'Any', hint: 'Every repo, even ones nobody has touched in months.' },
  { value: '30', name: 'Fair', hint: 'Hides stalled repos: those scoring under 30 of 100.' },
  { value: '60', name: 'Good', hint: 'Active repos where maintainers reply and merge (60+ of 100).' },
  { value: '80', name: 'Great', hint: 'Only the liveliest: recent commits, quick replies, PRs merged (80+ of 100).' },
] as const
export const DEFAULT_MIN_HEALTH = '30'

/** The health floor in a view (minHealth, or the older showLowHealth=true for "any"). */
export const minHealthOf = (get: (key: string) => string | null) => get('minHealth') ?? (get('showLowHealth') === 'true' ? '0' : DEFAULT_MIN_HEALTH)

/** URL changes that set the health floor (the default is left out; the older key is always cleared). */
export const healthUpdate = (value: string) => ({ minHealth: value === DEFAULT_MIN_HEALTH ? null : value, showLowHealth: null })

/** One active view filter, as a removable chip: `key` + `value` say what removing it clears. */
export type FilterChip = { key: string; value: string; label: string; list: boolean }

const LIST_KEYS = ['tiers', 'levels', 'labels', 'repoLang', 'tech', 'licenses', 'work']

/** Kinds of work (server ids → labels), matched by issue labels on the server. */
export const WORK_LABEL: Record<string, string> = { ...Object.fromEntries(WORK_KINDS.map((w) => [w.id, w.name])), [OTHER_WORK.id]: 'Other work' }
const DAYS: Record<string, string> = { '7': '7 days', '30': '30 days', '90': '90 days', '365': 'a year' }
const HOURS: Record<string, string> = { '24': '1 day', '72': '3 days', '168': '1 week' }

function labelFor(key: string, v: string): string | null {
  switch (key) {
    case 'tiers':
      return TIER_LABEL[v as Tier] ?? v
    case 'levels':
      return `L${v}`
    case 'labels':
      return `label: ${v}`
    case 'work':
      return WORK_LABEL[v] ?? v
    case 'tech':
      return techName(v) ?? v
    case 'repoLang':
    case 'licenses':
      return v
    case 'starsMin':
      return `${Number(v).toLocaleString()}+ stars`
    case 'starsMax':
      return `up to ${Number(v).toLocaleString()} stars`
    case 'minPoints':
      return `${v}+ XP`
    case 'maxComments':
      return `up to ${v} comments`
    case 'maxIssueAgeDays':
      return `opened within ${DAYS[v] ?? `${v} days`}`
    case 'pushedWithinDays':
      return `active within ${DAYS[v] ?? `${v} days`}`
    case 'maxReplyHours':
      return `replies within ${HOURS[v] ?? `${v}h`}`
    case 'minMergeRate':
      return `${Math.round(Number(v) * 100)}%+ PRs merged`
    case 'hasContributing':
      return v === 'true' ? 'has a contributing guide' : 'no contributing guide'
    case 'aiPolicy':
      return v === 'NONE' ? 'no AI rules' : v === 'MENTIONED' ? 'mentions AI' : 'AI policy unknown'
    case 'showEasier':
      return v === 'true' ? 'with easier levels' : null
    case 'showLowHealth':
      return v === 'true' ? 'with low-health repos' : null
    case 'minHealth':
      return v === '0' ? 'any repo health' : `repo health ${v}+`
    case 'unassignedNoPr':
      return v === 'false' ? 'with taken issues' : null
    case 'showClaimed':
      return v === 'true' ? 'with tracked issues' : null
    default:
      return null // sort and page aren't filters
  }
}

/** Every active filter in a view query string (URL form), one chip per value. */
export function filterChips(query: string): FilterChip[] {
  const chips: FilterChip[] = []
  new URLSearchParams(query).forEach((raw, key) => {
    const list = LIST_KEYS.includes(key)
    for (const value of list ? raw.split(',').filter(Boolean) : [raw]) {
      const label = labelFor(key, value)
      if (label) chips.push({ key, value, label, list })
    }
  })
  return chips
}

/** "Easy | label: bug | newest first" (for recent filters and presets). */
export function describeView(query: string): string {
  const parts = filterChips(query).map((c) => c.label)
  const q = new URLSearchParams(query)
  if (q.get('sort') || q.get('dir')) parts.push(`sort: ${sortLabel(q.get('sort'), q.get('dir'))}`)
  return parts.join(' | ') || 'no filters'
}

export type SortDir = 'asc' | 'desc'

/**
 * Every sort (ids match server/src/feed/feedQuery.ts): its plain name, and what each direction puts at the top.
 * Ascending unless dir=desc ("recommended" is always best match first); unknown values always go last.
 */
export const SORT_OPTIONS: { key: string; name: string; label: Record<SortDir, string>; hint: string }[] = [
  { key: 'recommended', name: 'Best match', label: { desc: 'Best match', asc: 'Weakest match' }, hint: 'Your level, languages, repo health and competition' },
  { key: 'points', name: 'XP', label: { desc: 'Most XP', asc: 'Least XP' }, hint: 'What a merge pays' },
  { key: 'newest', name: 'Date posted', label: { desc: 'Newest issues', asc: 'Oldest issues' }, hint: 'When the issue was opened' },
  { key: 'active', name: 'Last commit', label: { desc: 'Most recently active repos', asc: 'Least recently active repos' }, hint: 'How recently the repo changed' },
  { key: 'reply', name: 'Reply time', label: { asc: 'Fastest replies', desc: 'Slowest replies' }, hint: 'How soon maintainers answer' },
  { key: 'mergeRate', name: 'Merge rate', label: { desc: 'Highest merge rate', asc: 'Lowest merge rate' }, hint: 'Share of pull requests that get merged' },
  { key: 'competition', name: 'Competition', label: { asc: 'Least competition', desc: 'Most competition' }, hint: 'How many people are already on it' },
  { key: 'stars', name: 'Stars', label: { desc: 'Most stars', asc: 'Fewest stars' }, hint: 'How big the repo is' },
]

/** "Least XP", "Newest issues", … for a sort and direction (ascending when not given; best match is always best-first). */
export function sortLabel(sort: string | null, dir?: string | null): string {
  const o = SORT_OPTIONS.find((x) => x.key === (sort ?? 'recommended')) ?? SORT_OPTIONS[0]
  if (o.key === 'recommended') return o.label.desc
  return o.label[dir === 'desc' ? 'desc' : 'asc']
}
