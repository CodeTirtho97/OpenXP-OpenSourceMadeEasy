import { useState } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'
import type { DayReport } from '../../types/admin'
import { cx } from '../../utils/cx'
import { formatDay } from './statusFormat'

const DAYS = 30
const FIRST_ROWS = 7
const DAY_MS = 86_400_000

/** The last 30 finished days, newest first, from yesterday back to the first report (no endless empty rows on a new install). */
function dayList(history: DayReport[], now = Date.now()) {
  if (!history.length) return []
  const oldest = history.reduce((m, r) => (r.day < m ? r.day : m), history[0].day)
  const days: string[] = []
  for (let i = 1; i <= DAYS; i++) {
    const d = new Date(now - i * DAY_MS).toISOString().slice(0, 10)
    if (d < oldest) break
    days.push(d)
  }
  return days
}

/** Active players per day as bars, oldest on the left. One series: the title names it, and each bar says its value on hover. */
function ActivityBars({ days, byDay }: { days: string[]; byDay: Map<string, DayReport> }) {
  const ordered = [...days].reverse()
  const max = Math.max(1, ...ordered.map((d) => byDay.get(d)?.activePlayers ?? 0))
  return (
    <figure className="rounded-2xl border border-line bg-surface p-5">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold">Active players per day</span>
        <span className="font-mono text-xs text-muted">peak {max}</span>
      </figcaption>
      <div className="mt-4 flex h-28 items-end gap-[2px]" role="img" aria-label={`Active players per day for the last ${ordered.length} days. The table below has every number.`}>
        {ordered.map((d, i) => {
          const r = byDay.get(d)
          const v = r?.activePlayers ?? 0
          return (
            <div key={d} className="group relative flex h-full flex-1 items-end">
              {r ? (
                <span
                  className="w-full origin-bottom animate-grow-down rounded-t-[4px] bg-accent transition-opacity group-hover:opacity-80"
                  style={{ height: `${Math.max(v ? 4 : 2, (v / max) * 100)}%`, animationDelay: `${i * 15}ms` }}
                />
              ) : (
                <span className="h-full w-full rounded-t-[4px] border border-dashed border-line" />
              )}
              {/* Hover label */}
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 rounded-md border border-line bg-surface px-2 py-1 text-[11px] whitespace-nowrap text-fg opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                {formatDay(d)}: {r ? `${v} active` : 'no report'}
              </span>
            </div>
          )
        })}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[10px] text-muted">
        <span>{formatDay(ordered[0])}</span>
        <span>{formatDay(ordered[ordered.length - 1])}</span>
      </div>
    </figure>
  )
}

const COLS: { key: keyof DayReport; label: string; hint?: string }[] = [
  { key: 'players', label: 'Players', hint: 'accounts at the end of the day' },
  { key: 'activePlayers', label: 'Active' },
  { key: 'searches', label: 'Searches' },
  { key: 'claims', label: 'Claims' },
  { key: 'merges', label: 'Merges' },
  { key: 'xpAwarded', label: 'XP' },
  { key: 'errorCount', label: 'Errors' },
  { key: 'downtimeMinutes', label: 'Down (min)' },
  { key: 'restarts', label: 'Restarts' },
]

/**
 * One row per finished day: written once, shortly after midnight UTC. A day without a report means the
 * server wasn't running at any point after it ended to write one (it back-fills up to a week).
 */
export default function DailyLog({ history }: { history: DayReport[] }) {
  const byDay = new Map(history.map((r) => [r.day, r]))
  const days = dayList(history)
  const [all, setAll] = useState(false)
  const rows = all ? days : days.slice(0, FIRST_ROWS)

  return (
    <section aria-labelledby="log-title">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// daily log | last 30 days</p>
      <h2 id="log-title" className="mt-2 text-3xl font-bold tracking-tight">
        Daily <span className="text-level">log</span>
      </h2>
      <p className="mt-1 text-sm text-muted">A summary of each finished day (UTC), written once just after midnight and kept for a year.</p>

      {days.length === 0 ? (
        <div className="mt-6 flex items-center gap-4 rounded-2xl border border-dashed border-line-strong p-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-level-soft text-level">
            <CalendarDays aria-hidden className="h-5 w-5" />
          </span>
          <p className="text-sm text-muted">No finished days yet. The first summary appears after the next midnight (UTC); until then, "Today so far" above has the live numbers.</p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <ActivityBars days={days} byDay={byDay} />
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-line font-mono text-[10px] tracking-[0.14em] text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left font-normal">
                    Day (UTC)
                  </th>
                  {COLS.map((c) => (
                    <th key={c.key} scope="col" className="px-3 py-3 font-normal">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((d) => {
                  const r = byDay.get(d)
                  return (
                    <tr key={d} className="transition-colors hover:bg-surface-2/60" data-testid="log-row">
                      <th scope="row" className="px-4 py-2.5 text-left font-medium whitespace-nowrap">
                        {formatDay(d)}
                      </th>
                      {r ? (
                        COLS.map((c) => {
                          const v = Number(r[c.key] ?? 0)
                          const bad = (c.key === 'errorCount' || c.key === 'downtimeMinutes') && v > 0
                          return (
                            <td key={c.key} className={cx('px-3 py-2.5 font-mono tabular-nums', bad ? 'font-bold text-danger' : v === 0 ? 'text-muted/60' : '')}>
                              {v.toLocaleString()}
                              {c.key === 'players' && r.newPlayers > 0 && <span className="ml-1 text-[10px] text-success">+{r.newPlayers}</span>}
                              {c.key === 'searches' && r.searchesFailed > 0 && <span className="ml-1 text-[10px] text-danger">{r.searchesFailed} failed</span>}
                            </td>
                          )
                        })
                      ) : (
                        <td colSpan={COLS.length} className="px-3 py-2.5 text-left text-xs text-muted italic">
                          No report: the server didn't run after this day ended to write one.
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {days.length > FIRST_ROWS && (
              <button type="button" onClick={() => setAll((x) => !x)} aria-expanded={all} className="group flex w-full items-center justify-center gap-1.5 border-t border-line py-2.5 text-xs font-semibold text-muted transition-colors hover:bg-surface-2/60 hover:text-accent">
                {all ? 'Show the last week only' : `Show all ${days.length} days`}
                <ChevronDown aria-hidden className={cx('h-3.5 w-3.5 transition-transform', all && 'rotate-180')} />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
