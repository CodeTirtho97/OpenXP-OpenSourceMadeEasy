import { SlidersHorizontal } from 'lucide-react'
import type { ViewParams } from '../../hooks/useViewParams'
import { TIERS, TIER_LABEL, type Tier } from '../../types/scoring'
import { cx } from '../../utils/cx'
import { ago } from '../../utils/format'
import { WORK_KINDS } from '../../utils/stack'
import CountUp from '../ui/CountUp'
import { buttonClass } from '../ui/buttonClass'
import SortMenu from './SortMenu'

const TIER_ON: Record<Tier, string> = { EASY: 'border-success/60 bg-success-soft text-success', MEDIUM: 'border-warn/60 bg-warn-soft text-warn', HARD: 'border-danger/60 bg-danger-soft text-danger' }
const BARS: Record<Tier, number> = { EASY: 1, MEDIUM: 2, HARD: 3 }

/**
 * The head of the results: a section heading (how many, how fresh), then one light row of the filters people use
 * most (difficulty, kind of work), "All filters" and the sort. Filters change the list at once and never use a scan.
 */
export default function ResultsBar({
  view,
  total,
  userLevel,
  fetchedAt,
  truncated,
  activeCount,
  onAllFilters,
}: {
  view: ViewParams
  total: number
  userLevel: number
  fetchedAt: string | null
  truncated: boolean
  activeCount: number
  onAllFilters: () => void
}) {
  const tiers = view.getList('tiers')
  const work = view.getList('work')
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// missions found</p>
          <h2 id="results-title" className="mt-2 text-3xl font-bold tracking-tight" data-testid="result-count">
            <span className="text-accent">
              <CountUp value={total} />
            </span>{' '}
            mission{total === 1 ? '' : 's'} at L{userLevel}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {fetchedAt ? `Updated ${ago(fetchedAt)}` : 'Updating'}
            {truncated && ' | showing the 500 newest'}
          </p>
        </div>
        <SortMenu view={view} />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-y border-line py-3">
        {/* Difficulty: one joined control (a level of challenge) */}
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Difficulty</span>
          <div role="group" aria-label="Difficulty" className="inline-flex rounded-lg border border-line bg-bg p-0.5">
            {TIERS.map((t) => {
              const on = tiers.includes(t)
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  onClick={() => view.toggleInList('tiers', t)}
                  className={cx('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors', on ? TIER_ON[t] : 'text-muted hover:text-fg')}
                >
                  <svg viewBox="0 0 12 10" aria-hidden className="h-2.5 w-3">
                    {[0, 1, 2].map((i) => (
                      <rect key={i} x={i * 4.5} y={6 - i * 3} width="3" height={4 + i * 3} rx="0.8" fill="currentColor" opacity={i < BARS[t] ? 1 : 0.25} />
                    ))}
                  </svg>
                  {TIER_LABEL[t]}
                </button>
              )
            })}
          </div>
        </div>
        {/* Kind of work: separate tags with icons */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Work</span>
          <div role="group" aria-label="Kind of work" className="flex flex-wrap gap-1">
            {WORK_KINDS.map(({ id, name, icon: Icon }) => {
              const on = work.includes(id)
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => view.toggleInList('work', id)}
                  className={cx(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors',
                    on ? 'border-level/60 bg-level-soft font-semibold text-level' : 'border-dashed border-line-strong text-muted hover:border-solid hover:text-fg',
                  )}
                >
                  <Icon aria-hidden className="h-3 w-3" />
                  {name}
                </button>
              )
            })}
          </div>
        </div>
        <div className="ml-auto">
          <button type="button" onClick={onAllFilters} className={buttonClass('secondary', 'sm', 'rounded-lg')}>
            <SlidersHorizontal aria-hidden className="h-3.5 w-3.5" />
            All filters
            {activeCount > 0 && <span className="rounded-full bg-accent px-1.5 font-mono text-[10px] text-accent-fg">{activeCount}</span>}
          </button>
        </div>
      </div>
    </div>
  )
}
