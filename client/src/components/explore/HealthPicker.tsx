import { useId } from 'react'
import { HeartPulse } from 'lucide-react'
import type { ViewParams } from '../../hooks/useViewParams'
import { cx } from '../../utils/cx'
import { HEALTH_LEVELS, healthUpdate, minHealthOf } from '../../utils/filterLabels'

/**
 * The lowest repo health to show: Any | Fair | Good | Great, as one joined control. It's a view filter, so changing
 * it re-sorts what's already fetched and never uses a fresh search. `compact` drops the hint line (for tight rows).
 */
export default function HealthPicker({ view, compact = false, labelled = true }: { view: ViewParams; compact?: boolean; labelled?: boolean }) {
  const current = minHealthOf(view.get)
  const hintId = useId()
  const hint = HEALTH_LEVELS.find((h) => h.value === current)?.hint
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {labelled && (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          <HeartPulse aria-hidden className="h-3 w-3" />
          Repo health
        </span>
      )}
      <div role="radiogroup" aria-label="Repo health" aria-describedby={compact ? undefined : hintId} className="inline-flex rounded-lg border border-line bg-bg p-0.5">
        {HEALTH_LEVELS.map((h, i) => {
          const on = h.value === current
          return (
            <button
              key={h.value}
              type="button"
              role="radio"
              aria-checked={on}
              title={h.hint}
              onClick={() => view.setMany(healthUpdate(h.value))}
              className={cx('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors', on ? 'bg-success-soft text-success' : 'text-muted hover:text-fg')}
            >
              {/* A pulse that grows stronger with each step */}
              <svg viewBox="0 0 14 8" aria-hidden className="h-2 w-3.5">
                <polyline points={`0,4 4,4 6,${4 - i * 1.3} 8,${4 + i * 1.3} 10,4 14,4`} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />
              </svg>
              {h.name}
            </button>
          )
        })}
      </div>
      {!compact && hint && (
        <span id={hintId} className="text-xs text-muted">
          {hint}
        </span>
      )}
    </div>
  )
}
