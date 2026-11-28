import { Link } from 'react-router'
import { GitMerge, Target, Trophy } from 'lucide-react'
import type { ProgressStats } from '../../types/prs'
import type { Suggestions } from '../../types/suggestions'
import { cx } from '../../utils/cx'
import { plural } from '../../utils/format'
import Tooltip from '../ui/Tooltip'

const DAY_MS = 86_400_000
const LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MAX_SLOTS = 7 // bigger goals show a bar instead of one slot per merge

/** The seven UTC dates of this week, Monday first (from the server's week start when it sends one). */
export function weekDates(weekStartsAt: string | undefined, now = Date.now()) {
  let start = weekStartsAt ? Date.parse(weekStartsAt) : NaN
  if (Number.isNaN(start)) {
    const today = new Date(now)
    const midnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
    start = midnight - ((today.getUTCDay() + 6) % 7) * DAY_MS
  }
  return Array.from({ length: 7 }, (_, i) => new Date(start + i * DAY_MS).toISOString().slice(0, 10))
}

/** A day square's tooltip: the date, and what happened (or that it's still ahead). */
function DayTip({ day, merges, today, future }: { day: string; merges: number; today: boolean; future: boolean }) {
  const date = new Date(`${day}T12:00:00Z`).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })
  return (
    <>
      <span className="block font-semibold">
        {date}
        {today && <span className="ml-1.5 rounded bg-accent-soft px-1 font-mono text-[10px] text-accent">today</span>}
      </span>
      <span className="mt-0.5 block text-muted">
        {merges > 0 ? (
          <span className="font-semibold text-success">{plural(merges, 'merge')}</span>
        ) : future ? (
          'Still ahead this week'
        ) : today ? (
          'No merge yet today'
        ) : (
          'No merges'
        )}
      </span>
    </>
  )
}

/** One slot per merge the goal asks for: filled ones pop in with a merge icon, open ones wait (dashed). */
function Slots({ merged, goal }: { merged: number; goal: number }) {
  if (goal > MAX_SLOTS)
    return (
      <div className="h-3 w-full max-w-xs overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line">
        <div className="h-full origin-left animate-bar-fill rounded-full bg-success" style={{ width: `${Math.min(100, (merged / goal) * 100)}%` }} />
      </div>
    )
  const bonus = Math.max(0, merged - goal)
  return (
    <div className="flex flex-wrap items-center gap-2">
      {Array.from({ length: goal }, (_, i) => {
        const filled = i < merged
        return (
          <span
            key={`${i}-${filled}`}
            className={cx(
              'grid h-10 w-10 place-items-center rounded-xl font-mono text-xs font-bold',
              filled ? 'animate-pop bg-success text-bg shadow-[0_0_16px_-6px_var(--success)]' : 'border-2 border-dashed border-line-strong text-muted',
            )}
            style={{ animationDelay: `${200 + i * 90}ms` }}
          >
            {filled ? <GitMerge aria-hidden className="h-4.5 w-4.5" /> : i + 1}
          </span>
        )
      })}
      {bonus > 0 && <span className="animate-pop rounded-full bg-xp-soft px-2.5 py-1 font-mono text-xs font-bold text-xp">+{bonus} extra</span>}
    </div>
  )
}

/**
 * The weekly quest: the goal set in Settings ("merge N pull requests a week"), with a slot per merge, and the week's
 * merges by day. Runs Monday to Sunday (UTC), like the server's count.
 */
export default function WeekGoal({ weekly, heatmap }: { weekly: Suggestions['weekly'] | undefined; heatmap: ProgressStats['heatmap'] | undefined }) {
  const today = new Date().toISOString().slice(0, 10)
  const days = weekDates(weekly?.weekStartsAt)
  const counts = new Map((heatmap ?? []).map((d) => [d.date, d.count]))
  const goal = weekly?.goal ?? 0
  const merged = weekly?.mergedThisWeek ?? 0
  const reached = goal > 0 && merged >= goal
  const pct = goal > 0 ? Math.min(100, Math.round((merged / goal) * 100)) : 0
  const left = days.filter((d) => d >= today).length // days still open, today included

  const title = !weekly ? 'Weekly quest' : goal === 0 ? 'No weekly quest yet' : reached ? 'Weekly quest complete' : `Merge ${plural(goal, 'pull request')} this week`
  const status = !weekly
    ? 'Loading…'
    : goal === 0
      ? 'A weekly goal keeps the streak alive. Pick a number that fits your week.'
      : reached
        ? `${merged} merged this week. Anything more is a bonus.`
        : `${merged} of ${goal} merged so far. ${left <= 1 ? 'Last day to finish.' : `${left} days left, today included.`}`

  return (
    <section aria-labelledby="weekly-title" className={cx('relative rounded-2xl border bg-surface p-5 shadow-sm shadow-black/5 sm:p-6', reached ? 'border-success/40' : 'border-line')}>
      {/* The glow is clipped on its own, so the day tooltips can spill outside the card */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
        <div className={cx('absolute -right-16 -bottom-24 h-52 w-52 rounded-full blur-3xl', reached ? 'bg-success/15' : 'bg-accent/10')} />
      </div>
      <div className="relative grid items-center gap-6 lg:grid-cols-[1fr_auto] lg:gap-10">
        <div className="flex items-start gap-4">
          <span className={cx('relative grid h-11 w-11 shrink-0 place-items-center rounded-xl', reached ? 'bg-success-soft text-success' : 'bg-accent-soft text-accent')}>
            {reached ? <Trophy aria-hidden className="h-5 w-5 animate-pop" /> : <Target aria-hidden className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Weekly quest | Mon to Sun, UTC</p>
            <h2 id="weekly-title" className="mt-0.5 text-lg font-bold">
              {title}
            </h2>
            <p className="mt-0.5 text-sm text-muted" data-testid="weekly-status">
              {status}{' '}
              <Link to="/settings" className="font-semibold text-accent hover:underline">
                {goal === 0 ? 'Set a goal' : 'Change goal'}
              </Link>
            </p>
            {goal > 0 && (
              <div className="mt-4" role="progressbar" aria-label="Weekly goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${merged} of ${goal} merged`} data-testid="weekly">
                <Slots merged={merged} goal={goal} />
              </div>
            )}
          </div>
        </div>

        {/* The week's merges by day: lit squares for days with a merge */}
        <div>
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Merges by day</p>
          <ol className="flex gap-1.5 sm:gap-2" aria-label="Merges by day this week">
            {days.map((d, i) => {
              const n = counts.get(d) ?? 0
              const isToday = d === today
              const future = d > today
              return (
                <li key={d} className="flex flex-col items-center gap-1.5">
                  {/* Merged: lit. Past without a merge: a framed tile with a quiet dot. Today: accent frame with a beating dot. Ahead: dashed outline. */}
                  <Tooltip align={i >= 5 ? 'end' : 'center'} content={<DayTip day={d} merges={n} today={isToday} future={future} />}>
                    <span
                      className={cx(
                        'relative grid h-8 w-8 animate-pop place-items-center rounded-lg font-mono text-[11px] font-bold transition-colors',
                        n > 0
                          ? 'bg-heat-3 text-bg shadow-[0_0_14px_-5px_var(--heat-3)]'
                          : isToday
                            ? 'border-2 border-accent/70 bg-accent-soft'
                            : future
                              ? 'border border-dashed border-line-strong/70'
                              : 'border border-line-strong bg-surface-2',
                      )}
                      style={{ animationDelay: `${150 + i * 50}ms` }}
                    >
                      {n > 0 ? (
                        n
                      ) : isToday ? (
                        <span aria-hidden className="relative flex h-1.5 w-1.5">
                          <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60" />
                          <span className="relative h-1.5 w-1.5 rounded-full bg-accent" />
                        </span>
                      ) : future ? null : (
                        <span aria-hidden className="h-1 w-1 rounded-full bg-line-strong" />
                      )}
                    </span>
                  </Tooltip>
                  <span className={cx('font-mono text-[10px]', isToday ? 'font-bold text-accent' : 'text-muted')}>{isToday ? 'Today' : LABELS[i]}</span>
                  <span className="sr-only">: {plural(n, 'merge')}</span>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </section>
  )
}
