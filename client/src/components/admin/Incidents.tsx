import { useState, type ComponentType } from 'react'
import { Bug, ChevronRight, DatabaseZap, Power, PowerOff, ShieldCheck, type LucideProps } from 'lucide-react'
import type { Incident, IncidentKind } from '../../types/admin'
import { cx } from '../../utils/cx'
import { formatDuration, formatWhen } from './statusFormat'

const KIND: Record<IncidentKind, { label: string; icon: ComponentType<LucideProps>; tone: string; soft: string }> = {
  error: { label: 'Error', icon: Bug, tone: 'text-danger', soft: 'bg-danger-soft' },
  downtime: { label: 'Downtime', icon: PowerOff, tone: 'text-warn', soft: 'bg-warn-soft' },
  'db-down': { label: 'Database outage', icon: DatabaseZap, tone: 'text-warn', soft: 'bg-warn-soft' },
  start: { label: 'Start', icon: Power, tone: 'text-muted', soft: 'bg-surface-2' },
}

const FILTERS: { id: 'all' | 'problems' | IncidentKind; label: string; match: (k: IncidentKind) => boolean }[] = [
  { id: 'problems', label: 'Problems', match: (k) => k !== 'start' },
  { id: 'error', label: 'Errors', match: (k) => k === 'error' },
  { id: 'downtime', label: 'Downtime', match: (k) => k === 'downtime' || k === 'db-down' },
  { id: 'start', label: 'Restarts', match: (k) => k === 'start' },
  { id: 'all', label: 'All', match: () => true },
]

/** Roughly how many rows fit in the panel before it starts to scroll */
const SCROLL_HINT_AT = 6

function Row({ e }: { e: Incident }) {
  const k = KIND[e.kind]
  const outage = e.durationMs !== null && (e.kind === 'downtime' || e.kind === 'db-down')
  const body = (
    <>
      <span className={cx('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg', k.soft, k.tone)}>
        <k.icon aria-hidden className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-semibold">{e.message}</span>
          {outage && <span className={cx('rounded-md px-1.5 py-px font-mono text-[11px] font-bold', k.soft, k.tone)}>{formatDuration(e.durationMs!)}</span>}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-muted">
          <span>{formatWhen(e.at)}</span>
          {outage && e.from && (
            <>
              <span aria-hidden className="text-line-strong">|</span>
              <span>from {formatWhen(e.from)}</span>
            </>
          )}
          {e.source && (
            <>
              <span aria-hidden className="text-line-strong">|</span>
              <span>{e.source}</span>
            </>
          )}
        </span>
      </span>
    </>
  )
  if (!e.detail) return <li className="flex gap-3 px-4 py-3">{body}</li>
  return (
    <li>
      <details className="group/d">
        <summary className="flex cursor-pointer list-none gap-3 px-4 py-3 transition-colors hover:bg-surface-2/60 [&::-webkit-details-marker]:hidden">
          {body}
          <ChevronRight aria-hidden className="mt-2 h-4 w-4 shrink-0 text-muted transition-transform group-open/d:rotate-90" />
        </summary>
        <pre className="mx-4 mb-3 overflow-x-auto rounded-lg border border-line bg-bg p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted">{e.detail.split(' | ').join('\n')}</pre>
      </details>
    </li>
  )
}

/** Errors, outages and restarts, newest first (the last 50 are sent; each is kept 90 days). */
export default function Incidents({ incidents }: { incidents: Incident[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('problems')
  const f = FILTERS.find((x) => x.id === filter)!
  const shown = incidents.filter((e) => f.match(e.kind))

  return (
    <section aria-labelledby="incidents-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// incidents | latest 50</p>
          <h2 id="incidents-title" className="mt-2 text-3xl font-bold tracking-tight">
            Errors and <span className="text-danger">downtime</span>
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Crashed requests, failed background syncs, database drops and time the server was off. Downtime is found at the next start, accurate to about 5 minutes.
          </p>
        </div>
        <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
          {FILTERS.map((x) => {
            const n = incidents.filter((e) => x.match(e.kind)).length
            const on = x.id === filter
            return (
              <button
                key={x.id}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(x.id)}
                className={cx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors', on ? 'border-accent bg-accent text-accent-fg' : 'border-line text-muted hover:border-line-strong hover:text-fg')}
              >
                {x.label}
                <span className={cx('rounded-full px-1.5 font-mono text-[10px]', on ? 'bg-accent-fg/20' : 'bg-surface-2')}>{n}</span>
              </button>
            )
          })}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="mt-6 flex items-center gap-4 rounded-2xl border border-success/40 bg-success-soft/40 p-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success-soft text-success">
            <ShieldCheck aria-hidden className="h-5 w-5" />
          </span>
          <p className="text-sm">{filter === 'start' ? 'No restarts recorded.' : 'Nothing to report. No errors or outages recorded.'}</p>
        </div>
      ) : (
        <div key={filter} className="mt-6 animate-fade-up overflow-hidden rounded-2xl border border-line bg-surface">
          {/* Fixed-height panel: the list scrolls inside it instead of stretching the page */}
          <ul tabIndex={0} aria-label={`${f.label}: ${shown.length} entries`} className="max-h-112 divide-y divide-line overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
            {shown.map((e) => (
              <Row key={e.id} e={e} />
            ))}
          </ul>
          {shown.length > SCROLL_HINT_AT && (
            <p className="border-t border-line px-4 py-2 font-mono text-[11px] text-muted">
              {shown.length} entries | scroll the list for older ones
            </p>
          )}
        </div>
      )}
    </section>
  )
}
