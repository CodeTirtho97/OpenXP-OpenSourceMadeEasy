import { TIER_LABEL, type Tier } from '../types/scoring'

const STYLE: Record<Tier, string> = {
  EASY: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  MEDIUM: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  HARD: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
}

export default function TierBadge({ tier }: { tier: Tier }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STYLE[tier]}`}>{TIER_LABEL[tier]}</span>
}
