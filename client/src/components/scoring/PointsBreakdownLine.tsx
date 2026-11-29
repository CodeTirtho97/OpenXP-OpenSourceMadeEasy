import type { PointsBreakdown } from '../../types/scoring'

const CAP_TEXT: Record<string, string> = {
  NOT_MERGED: 'only merged PRs earn XP',
  EASY_PER_REPO_CAP: 'easy-task limit for this repo reached',
  PRACTICE_REPO_CAP: 'the practice repo only scores once',
  SELF_MERGED: 'you merged it yourself, so nobody else accepted the work',
}

/** "80 × 1.5 + 25 (first PR in a new organisation) = 145 XP", or why it scored 0. */
export default function PointsBreakdownLine({ points, b }: { points: number; b: PointsBreakdown }) {
  if (b.capsApplied.length > 0) {
    const reason = b.capsApplied.map((c) => CAP_TEXT[c] ?? (c.startsWith('DOCS_ONLY') ? 'docs-only PRs stop scoring above Level 2' : c)).join(', ')
    return <span className="text-xs text-muted">0 XP: {reason}</span>
  }
  const parts = [`${b.base}`]
  if (b.multiplier !== 1) parts.push(`× ${b.multiplier}`)
  if (b.belowLevel) parts.push(`× ${b.belowLevelFactor}`)
  return (
    <span className="font-mono text-[11px] text-muted" data-testid="breakdown">
      {parts.join(' ')}
      {b.bonuses.map((bonus) => ` + ${bonus.points} (${bonus.name.toLowerCase()})`).join('')} = <strong className="text-xp">{points} XP</strong>
    </span>
  )
}
