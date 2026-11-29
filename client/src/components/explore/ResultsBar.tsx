import { SlidersHorizontal, Zap } from 'lucide-react'
import type { ViewParams } from '../../hooks/useViewParams'
import type { FeedPreview } from '../../types/feed'
import { healthUpdate } from '../../utils/filterLabels'
import { TIERS, TIER_LABEL, type Tier } from '../../types/scoring'
import { cx } from '../../utils/cx'
import { ago } from '../../utils/format'
import { OTHER_WORK, WORK_KINDS } from '../../utils/stack'
import Tooltip from '../ui/Tooltip'
import CountUp from '../ui/CountUp'
import { buttonClass } from '../ui/buttonClass'
import HealthPicker from './HealthPicker'
import SortMenu from './SortMenu'

const TIER_ON: Record<Tier, string> = { EASY: 'border-success/60 bg-success-soft text-success', MEDIUM: 'border-warn/60 bg-warn-soft text-warn', HARD: 'border-danger/60 bg-danger-soft text-danger' }
const BARS: Record<Tier, number> = { EASY: 1, MEDIUM: 2, HARD: 3 }

/** "24s", "1m 05s" (or "24 seconds" spelled out). */
function tookText(ms: number, long = false) {
  const s = Math.max(1, Math.round(ms / 1000))
  if (s < 60) return long ? `${s} second${s === 1 ? '' : 's'}` : `${s}s`
  return long ? `${Math.floor(s / 60)} min ${s % 60} s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}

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
  lowHealthHidden = 0,
  funnel = null,
  speed = null,
  workFacets = null,
}: {
  /** Kinds of work in this search's results (to leave out kinds it has none of) */
  workFacets?: { value: string; count: number }[] | null
  /** How long the scan behind this list took (shown quietly next to "Updated") */
  speed?: { ms: number; issues?: number | null; repos?: number | null } | null
  view: ViewParams
  /** Matches the health floor hides */
  lowHealthHidden?: number
  /** How the scan narrowed down (found → passed every check) */
  funnel?: FeedPreview['funnel'] | null
  total: number
  userLevel: number
  fetchedAt: string | null
  truncated: boolean
  activeCount: number
  onAllFilters: () => void
}) {
  const tiers = view.getList('tiers')
  const work = view.getList('work')
  // Whether this search has any issues of a kind (null until known: then every kind shows). Only used to leave out
  // kinds with none; not shown, since it's counted before the health and "not taken" filters
  const workCount = (id: string) => (workFacets ? (workFacets.find((f) => f.value === id)?.count ?? 0) : null)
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
            {speed && (
              <>
                {' | '}
                <Tooltip content={`${speed.issues != null && speed.repos != null ? `${speed.issues.toLocaleString()} issues across ${speed.repos} repos` : 'Every issue'} found, health-checked and sorted for you in ${tookText(speed.ms, true)}`}>
                  <span tabIndex={0} className="group/speed cursor-help rounded focus-visible:outline-2 focus-visible:outline-accent" data-testid="scan-speed">
                    <Zap aria-hidden className="inline h-3 w-3 -translate-y-px fill-current text-xp/70 transition-colors group-hover/speed:text-xp" />
                    <span className="font-mono text-xs"> scanned in {tookText(speed.ms)}</span>
                  </span>
                </Tooltip>
              </>
            )}
            {truncated && ' | showing the 500 newest'}
            {funnel && funnel.found !== null && funnel.atLevel !== null && (
              <span data-testid="funnel-summary">
                {' | '}
                {funnel.found} scouted, {funnel.atLevel} passed every check
              </span>
            )}
          </p>
          {lowHealthHidden > 0 && (
            <p className="mt-1 text-xs text-muted" data-testid="low-health-hidden">
              {lowHealthHidden} hidden for low repo health{' | '}
              <button type="button" onClick={() => view.setMany(healthUpdate('0'))} className="font-semibold text-accent hover:underline">
                Show them
              </button>
            </p>
          )}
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
        <HealthPicker view={view} compact />
        {/* Kind of work: tags with icons (kinds this search doesn't have are left out), then "Other" set apart */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Work</span>
          <div role="group" aria-label="Kind of work" className="flex flex-wrap items-center gap-1">
            {WORK_KINDS.map(({ id, name, icon: Icon }) => {
              const on = work.includes(id)
              if (workCount(id) === 0 && !on) return null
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
            {(workCount(OTHER_WORK.id) !== 0 || work.includes(OTHER_WORK.id)) && (
              <>
                <span aria-hidden className="mx-1 h-4 w-px bg-line-strong" />
                <Tooltip content="Issues that fit none of these: no kind label, and nothing in the title gives it away.">
                  <button
                    type="button"
                    aria-pressed={work.includes(OTHER_WORK.id)}
                    onClick={() => view.toggleInList('work', OTHER_WORK.id)}
                    data-testid="work-other"
                    className={cx(
                      'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors',
                      work.includes(OTHER_WORK.id) ? 'border-fg/60 bg-fg/10 text-fg' : 'border-transparent bg-surface-2 text-muted hover:border-line-strong hover:text-fg',
                    )}
                  >
                    <OTHER_WORK.icon aria-hidden className="h-3 w-3" />
                    {OTHER_WORK.name}
                  </button>
                </Tooltip>
              </>
            )}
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
