import { GitMerge, Zap } from 'lucide-react'
import type { Suggestions } from '../../types/suggestions'
import SuggestionCard from '../SuggestionCard'
import AnimatedSvg from '../ui/AnimatedSvg'
import StarterPath from './StarterPath'

type NextUp = NonNullable<Suggestions['nextUp']>

/** A merge in a repo, flowing into the next issue there (which pays a second-PR bonus). */
function ComboArt() {
  return (
    <AnimatedSvg viewBox="0 0 200 70" className="h-16 w-full max-w-50">
      <line x1="16" y1="35" x2="184" y2="35" strokeWidth="3" strokeLinecap="round" strokeDasharray="5 6" className="animate-dash stroke-line-strong" />
      <circle cx="24" cy="35" r="12" className="fill-success-soft stroke-success" strokeWidth="2.5" />
      <path d="M19 35l4 4 7-8" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="stroke-success" />
      <circle r="4" className="fill-xp">
        <animateMotion dur="2.4s" repeatCount="indefinite" path="M36 35 H164" />
      </circle>
      <circle cx="176" cy="35" r="12" strokeWidth="2.5" className="fill-accent-soft stroke-accent">
        <animate attributeName="r" values="12;14;12" dur="2.4s" repeatCount="indefinite" />
      </circle>
      <text x="176" y="39" textAnchor="middle" className="fill-accent font-mono text-[11px] font-bold">
        2
      </text>
    </AnimatedSvg>
  )
}

/** After a merge: the next issue in the same repo, framed as a combo (a second PR there earns a bonus). */
function ComboBonus({ next }: { next: NextUp }) {
  return (
    <section aria-labelledby="next-title" className="relative grid items-center gap-6 overflow-hidden rounded-3xl border border-success/40 bg-surface p-6 sm:p-8 lg:grid-cols-[1fr_1fr]">
      <div aria-hidden className="absolute -top-24 -left-16 h-56 w-56 rounded-full bg-success/10 blur-3xl" />
      <div className="relative">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-xp/40 bg-xp-soft px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider text-xp uppercase">
          <Zap aria-hidden className="h-3 w-3 fill-current" /> Combo bonus
        </p>
        <h3 id="next-title" className="mt-3 flex items-center gap-2 text-2xl font-bold tracking-tight">
          <GitMerge aria-hidden className="h-6 w-6 shrink-0 text-success" />
          Next up in {next.basedOn.repoFullName}
        </h3>
        <p className="mt-2 text-sm text-muted">
          Your PR{' '}
          <a href={next.basedOn.prUrl} target="_blank" rel="noreferrer" className="font-mono text-accent hover:underline">
            #{next.basedOn.prNumber}
          </a>{' '}
          was merged. A second PR in the same repo earns a bonus, and you already know the codebase.
        </p>
        <div className="mt-4">
          <ComboArt />
        </div>
      </div>
      <div className="relative">
        {next.issue ? (
          <ul>
            <SuggestionCard issue={next.issue} />
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-line-strong p-5 text-sm text-muted">No open issue there fits you right now. Check back after the next search refresh.</p>
        )}
      </div>
    </section>
  )
}

/**
 * What to do next: the starter path for new players (until Level 2), the combo after a merge, or both.
 * Renders nothing when there's neither.
 */
export default function NextMove({ suggestions, xp }: { suggestions: Suggestions | undefined; xp: number }) {
  const path = suggestions?.starterPath
  const next = suggestions?.nextUp
  if (!path && !next) return null
  const done = path ? path.steps.filter((s) => s.done).length : 0
  return (
    <section aria-labelledby="next-move-title" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// your next move</p>
          <h2 id="next-move-title" className="mt-2 text-3xl font-bold tracking-tight">
            {path ? (
              <>
                Your <span className="text-xp">starter path</span>
              </>
            ) : (
              <>
                Keep the <span className="text-success">streak</span> going
              </>
            )}
          </h2>
          {path && <p className="mt-1 max-w-xl text-sm text-muted">Three steps from your first pull request to Level 2. Do them in order, one at a time.</p>}
        </div>
        {path && (
          <p className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="rounded-md bg-xp-soft px-2 py-1 font-bold text-xp">
              Main quest | {done}/{path.steps.length} done
            </span>
            <span className="rounded-md bg-surface-2 px-2 py-1 text-muted">{path.pointsToGo} XP to Level 2</span>
          </p>
        )}
      </div>
      {next && <ComboBonus next={next} />}
      {path && <StarterPath path={path} xp={xp} />}
    </section>
  )
}
