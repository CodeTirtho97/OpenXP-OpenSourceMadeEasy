import type { CSSProperties } from 'react'
import { ArrowUpRight, Sparkles, Star } from 'lucide-react'
import type { FeedIssue } from '../../types/feed'
import TierBadge from '../scoring/TierBadge'
import Card from '../ui/Card'
import LevelBadge from '../ui/LevelBadge'
import XpTag from '../ui/XpTag'

/** A compact issue suggestion for the dashboard (the full card lives on Explore). */
export default function SuggestionCard({ issue, rank }: { issue: FeedIssue; rank?: number }) {
  return (
    <Card as="li" interactive className="group relative flex flex-col overflow-hidden p-4" data-testid="suggestion" style={rank ? ({ '--i': rank } as CSSProperties) : undefined}>
      {rank !== undefined && (
        <span aria-hidden className="pointer-events-none absolute -right-1 -bottom-4 font-mono text-7xl font-bold text-accent opacity-[0.07] transition-opacity group-hover:opacity-15">
          0{rank}
        </span>
      )}
      <p className="flex items-center gap-2 font-mono text-[11px] text-muted">
        <span className="truncate">{issue.repo.fullName}</span>
        <span className="ml-auto inline-flex shrink-0 items-center gap-0.5">
          <Star aria-hidden className="h-3 w-3" />
          {issue.repo.stars.toLocaleString()}
        </span>
      </p>
      <a href={issue.url} target="_blank" rel="noreferrer" className="mt-2 flex items-start gap-1 font-semibold leading-snug transition-colors hover:text-accent">
        <span>{issue.title}</span>
        <ArrowUpRight aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-0 transition-all group-hover:opacity-100" />
      </a>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3 text-xs">
        <span className="inline-flex items-center gap-1 font-mono font-semibold text-level">
          <LevelBadge level={issue.level} size="sm" />
          <span className="sr-only">Level {issue.level}</span>
        </span>
        <TierBadge tier={issue.tier} />
        <XpTag points={issue.effectivePoints} className="ml-auto" />
      </div>
      {issue.whyChips.length > 0 && (
        <p className="mt-3 flex flex-wrap items-center gap-1 border-t border-dashed border-line pt-3 text-xs">
          <Sparkles aria-hidden className="h-3 w-3 text-accent" />
          {issue.whyChips.map((w) => (
            <span key={w} className="rounded-md bg-accent-soft px-1.5 py-0.5 text-accent">
              {w}
            </span>
          ))}
        </p>
      )}
    </Card>
  )
}
