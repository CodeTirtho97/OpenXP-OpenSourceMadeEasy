import { TIER_LABEL, type Tier } from '../../types/scoring'

const STYLE: Record<Tier, string> = {
  EASY: 'bg-success-soft text-success',
  MEDIUM: 'bg-warn-soft text-warn',
  HARD: 'bg-danger-soft text-danger',
}
const BARS: Record<Tier, number> = { EASY: 1, MEDIUM: 2, HARD: 3 }

/** Difficulty chip with signal bars (1 easy, 2 medium, 3 hard). */
export default function TierBadge({ tier }: { tier: Tier }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold ${STYLE[tier]}`}>
      <svg viewBox="0 0 12 10" aria-hidden className="h-2.5 w-3">
        {[0, 1, 2].map((i) => (
          <rect key={i} x={i * 4.5} y={6 - i * 3} width="3" height={4 + i * 3} rx="0.8" fill="currentColor" opacity={i < BARS[tier] ? 1 : 0.25} />
        ))}
      </svg>
      {TIER_LABEL[tier]}
    </span>
  )
}
