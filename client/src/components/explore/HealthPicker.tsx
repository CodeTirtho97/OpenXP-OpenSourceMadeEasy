import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { HeartPulse } from 'lucide-react'
import { retryUnlessClientError } from '../../api/client'
import { fetchLevels } from '../../api/scoring'
import type { ClassifierSummary } from '../../types/scoring'
import type { ViewParams } from '../../hooks/useViewParams'
import { cx } from '../../utils/cx'
import { HEALTH_LEVELS, healthUpdate, minHealthOf } from '../../utils/filterLabels'

/**
 * The lowest repo health to show: Any | Fair | Good | Great, as one joined control. It's a view filter, so changing
 * it re-sorts what's already fetched and never uses a fresh search. `compact` drops the hint line (for tight rows).
 */
export default function HealthPicker({ view, compact = false, labelled = true, explain = false }: { view: ViewParams; compact?: boolean; labelled?: boolean; explain?: boolean }) {
  const current = minHealthOf(view.get)
  // With `explain`: the HP bar under the picker shows how the score is made (from the live config)
  const config = useQuery({ queryKey: ['levels'], queryFn: fetchLevels, staleTime: Infinity, retry: retryUnlessClientError, enabled: explain })
  const healthConfig = explain ? config.data?.classifier.health : undefined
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
      <div role="radiogroup" aria-label="Repo health" aria-describedby={compact || healthConfig ? undefined : hintId} className="inline-flex rounded-lg border border-line bg-bg p-0.5">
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
      {healthConfig && (
        <div className="basis-full">
          <HealthBar h={healthConfig} floor={Number(current)} hint={hint ?? ''} />
        </div>
      )}
      {!compact && !healthConfig && hint && (
        <span id={hintId} className="text-xs text-muted">
          {hint}
        </span>
      )}
    </div>
  )
}

const pct = (n: number) => `${Math.round(n * 100)}%`

/** The four parts of the health score, from the live config: weight, colour and how each is scored. */
function healthParts(h: ClassifierSummary['health']) {
  const half = h.staleRecency === 0.5 ? 'half' : pct(h.staleRecency)
  return [
    { key: 'recency', name: 'Commits', full: 'Recent commits', w: h.weights.recency, tone: 'bg-accent', says: `full marks for a commit in the last ${h.recentDays} days, ${half} up to ${h.staleDays} days, none after that.` },
    {
      key: 'reply',
      name: 'Replies',
      full: 'Reply speed',
      w: h.weights.reply,
      tone: 'bg-level',
      says: `how fast maintainers first answer an issue: full marks right away, none after ${h.replyWindowDays} days. No data yet counts as ${pct(h.unknownReply)}.`,
    },
    { key: 'merge', name: 'Merges', full: 'PRs merged', w: h.weights.merge, tone: 'bg-xp', says: `the share of recent pull requests that got merged. No data yet counts as ${pct(h.unknownMerge)}.` },
    { key: 'community', name: 'Files', full: 'Community files', w: h.weights.community, tone: 'bg-success', says: 'contributing guide, code of conduct, CI checks and a license, a quarter each.' },
  ]
}

/**
 * Repo HP: the 0–100 health score as a bar made of its four parts (widths are their weights), with a notch at the
 * minimum you picked; the stretch below it is hatched out. Point at (or tap, or tab to) a part to read how it's scored.
 */
function HealthBar({ h, floor, hint }: { h: ClassifierSummary['health']; floor: number; hint: string }) {
  const parts = healthParts(h)
  const [active, setActive] = useState<string | null>(null)
  const on = parts.find((p) => p.key === active)
  return (
    <div className="mt-4 max-w-sm">
      <div className="relative">
        <div role="group" aria-label="How repo health is scored" className="flex gap-0.5">
          {parts.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-label={`${p.full}: ${pct(p.w)} of the score`}
              aria-pressed={active === p.key}
              onMouseEnter={() => setActive(p.key)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(p.key)}
              onBlur={() => setActive(null)}
              onClick={() => setActive((a) => (a === p.key ? null : p.key))}
              className="group/part flex min-w-0 flex-col gap-1.5 text-left focus-visible:outline-none"
              style={{ width: pct(p.w) }}
              data-testid={`hp-${p.key}`}
            >
              <span
                className={cx(
                  'block h-3 w-full transition-opacity group-first/part:rounded-l-full group-last/part:rounded-r-full group-focus-visible/part:ring-2 group-focus-visible/part:ring-fg',
                  p.tone,
                  active && active !== p.key && 'opacity-30',
                )}
              />
              <span className={cx('truncate font-mono text-[10px] uppercase tracking-wider', active === p.key ? 'text-fg' : 'text-muted')}>
                {p.name} <span className="opacity-70">{pct(p.w)}</span>
              </span>
            </button>
          ))}
        </div>
        {floor > 0 && (
          <>
            {/* Below your minimum: hatched out */}
            <span
              aria-hidden
              className="pointer-events-none absolute top-0 left-0 h-3 rounded-l-full"
              style={{ width: `${floor}%`, backgroundImage: 'repeating-linear-gradient(-45deg, var(--bg) 0 3px, transparent 3px 6px)', opacity: 0.75 }}
            />
            <span aria-hidden className="pointer-events-none absolute -top-1.5 h-6 w-0.5 -translate-x-1/2 rounded-full bg-fg transition-[left] duration-300" style={{ left: `${floor}%` }} />
          </>
        )}
      </div>
      <p className="mt-2 min-h-10 text-xs leading-relaxed text-muted" aria-live="polite" data-testid="says-health">
        {on ? (
          <>
            <strong className="font-semibold text-fg">
              {on.full} | {pct(on.w)}:
            </strong>{' '}
            {on.says}
          </>
        ) : (
          <>
            {hint} {floor > 0 ? `A repo has to fill its bar past the line.` : ''} <span className="text-fg/80">Point at a part to see how it's scored.</span>
          </>
        )}
      </p>
    </div>
  )
}
