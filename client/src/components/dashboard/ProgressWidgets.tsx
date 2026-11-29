import { useRef, useState, type ComponentType, type PointerEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, CalendarRange, Flame, GitMerge, RefreshCw, Target, type LucideProps } from 'lucide-react'
import { fetchGsocMeter, fetchProgress } from '../../api/prs'
import type { ProgressStats } from '../../types/prs'
import { ApiError } from '../../api/client'
import UpgradePrompt from '../plans/UpgradePrompt'
import Skeleton from './Skeleton'
import Card from '../ui/Card'
import CountUp from '../ui/CountUp'
import ProgressBar from '../ui/ProgressBar'
import { cx } from '../../utils/cx'
import { useNow } from '../../hooks/useNow'

const COLOUR = { green: 'bg-success', amber: 'bg-warn', red: 'bg-danger' }
const TEXT = { green: 'text-success', amber: 'text-warn', red: 'text-danger' }
const SHADES = ['bg-heat-0', 'bg-heat-1', 'bg-heat-2', 'bg-heat-3']
const shade = (count: number) => SHADES[Math.min(count, 3)]

/** GSoC beginner meter (plan §13.4). */
export function GsocMeterCard() {
  const queryClient = useQueryClient()
  const meter = useQuery({ queryKey: ['gsoc'], queryFn: () => fetchGsocMeter(false), retry: false, staleTime: 60 * 60_000 })
  const refresh = useMutation({ mutationFn: () => fetchGsocMeter(true), onSuccess: (data) => queryClient.setQueryData(['gsoc'], data) })
  const m = refresh.data ?? meter.data

  return (
    <Card aria-labelledby="gsoc-title" className="relative flex flex-col overflow-hidden">
      <div aria-hidden className="absolute -top-16 -right-16 h-40 w-40 rounded-full bg-level/10 blur-3xl" />
      <h3 id="gsoc-title" className="relative flex items-center gap-2 font-bold">
        <Target aria-hidden className="h-4 w-4 text-level" />
        GSoC beginner meter
      </h3>
      {meter.isPending && <p className="mt-2 font-mono text-sm text-muted">Counting…</p>}
      {meter.error instanceof ApiError && <UpgradePrompt error={meter.error} />}
      {m && (
        <div className="relative flex flex-1 flex-col">
          <p className={`mt-3 font-mono text-4xl font-bold tabular-nums ${TEXT[m.colour]}`} data-testid="gsoc-count">
            {m.count} / {m.threshold}
          </p>
          <p className="text-xs text-muted">open-source PRs and issues</p>
          <div className="mt-3">
            <ProgressBar value={m.count} max={m.threshold} label="Open-source PRs and issues" fillClassName={COLOUR[m.colour]} fillTestId="gsoc-bar" shimmer />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">{m.note}</p>
          <div className="mt-auto flex items-center gap-2 pt-3 text-xs">
            {m.stale && (
              <button
                type="button"
                onClick={() => refresh.mutate()}
                disabled={refresh.isPending}
                className="group inline-flex items-center gap-1 rounded-md border border-line-strong px-2 py-0.5 hover:border-accent hover:text-accent disabled:opacity-50"
              >
                <RefreshCw aria-hidden className={`h-3 w-3 transition-transform duration-500 group-hover:rotate-180 ${refresh.isPending ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            )}
            {m.quotaExceeded && <span className="text-warn">Refreshes used up for today.</span>}
          </div>
        </div>
      )}
    </Card>
  )
}

function StatTile({ icon: Icon, value, label, tone, hot }: { icon: ComponentType<LucideProps>; value: number; label: string; tone: string; hot?: boolean }) {
  return (
    <div className="group rounded-xl border border-line px-3 py-3 text-center transition-colors hover:border-line-strong">
      <p className={cx('flex items-center justify-center gap-1.5 font-mono text-2xl font-bold tabular-nums', tone)}>
        <Icon aria-hidden className={cx('h-5 w-5 transition-transform duration-300 group-hover:-rotate-6', hot && 'fill-current/30')} />
        <CountUp value={value} duration={700} />
      </p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  )
}

type HoverDay = { day: ProgressStats['heatmap'][number]; x: number; y: number; edge: 'start' | 'center' | 'end' }

/** The heatmap's tooltip, above the square under the pointer: the date, then merges and XP. */
function DayTip({ hover, today }: { hover: HoverDay; today: string }) {
  const { day, x, y, edge } = hover
  const date = new Date(`${day.date}T12:00:00Z`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  const shift = edge === 'center' ? '-50%' : edge === 'end' ? 'calc(-100% + 14px)' : '-14px'
  return (
    <span
      key={day.date}
      role="tooltip"
      data-testid="heatmap-tip"
      className="pointer-events-none absolute z-20 w-max animate-fade-in rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs leading-snug shadow-xl shadow-black/20"
      style={{ left: x, top: y - 8, transform: `translate(${shift}, -100%)` }}
    >
      <span className="block font-semibold">
        {date}
        {day.date === today && <span className="ml-1.5 rounded bg-accent-soft px-1 font-mono text-[10px] text-accent">today</span>}
      </span>
      <span className="mt-0.5 flex items-center gap-1.5 text-muted">
        {day.count > 0 ? (
          <>
            <GitMerge aria-hidden className="h-3 w-3 text-success" />
            <span className="font-semibold text-fg">{day.count} merged</span>
            {day.points > 0 && (
              <>
                <span aria-hidden className="text-line-strong">|</span>
                <span className="font-mono font-semibold text-xp">+{day.points} XP</span>
              </>
            )}
          </>
        ) : (
          'No merges'
        )}
      </span>
      {/* Arrow, under the square */}
      <span aria-hidden className="absolute -bottom-1 h-2 w-2 rotate-45 border-r border-b border-line bg-surface" style={{ left: edge === 'center' ? '50%' : edge === 'end' ? 'calc(100% - 14px)' : '14px', transform: 'translateX(-50%) rotate(45deg)' }} />
    </span>
  )
}

/** Contribution heatmap and streaks from merged PRs (plan §13.5). */
export function HeatmapCard({ refetchInterval }: { refetchInterval?: number }) {
  const { data, isError } = useQuery({ queryKey: ['progress'], queryFn: fetchProgress, staleTime: 60_000, refetchInterval })
  const now = useNow()
  // The square under the pointer, and where its tooltip goes (one tooltip that follows the pointer, not one per square)
  const [hover, setHover] = useState<HoverDay | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const point = (day: ProgressStats['heatmap'][number]) => (e: PointerEvent<HTMLSpanElement>) => {
    if (!box.current) return
    const b = box.current.getBoundingClientRect()
    const c = e.currentTarget.getBoundingClientRect()
    const x = c.left + c.width / 2 - b.left
    // Near either edge, the tooltip lines up with that edge instead of centring (so it never spills out of the card)
    const edge = x < 90 ? 'start' : x > b.width - 90 ? 'end' : 'center'
    setHover({ day, x, y: c.top - b.top, edge })
  }
  if (isError)
    return (
      <Card>
        <p role="alert" className="text-sm text-danger">
          Couldn't load your merge history.
        </p>
      </Card>
    )
  if (!data) return <Skeleton className="h-64" />
  // Columns of 7 days (oldest first), starting on the week of the first day
  const first = new Date(`${data.heatmap[0].date}T00:00:00Z`)
  const pad = (first.getUTCDay() + 6) % 7 // Monday-first
  const cells = [...Array.from({ length: pad }, () => null), ...data.heatmap]
  const weeks: (typeof data.heatmap[number] | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  const today = new Date(now).toISOString().slice(0, 10)

  return (
    <Card aria-labelledby="heatmap-title">
      <h3 id="heatmap-title" className="flex items-center gap-2 font-bold">
        <CalendarDays aria-hidden className="h-4 w-4 text-accent" />
        Merged PRs this year
      </h3>

      <div className="mt-4 grid grid-cols-3 gap-3" data-testid="streaks" role="group" aria-label={`${data.mergedThisYear} merged, ${data.weekStreak}-week streak, ${data.dayStreak}-day streak`}>
        <StatTile icon={GitMerge} value={data.mergedThisYear} label="merged this year" tone="text-accent" />
        <StatTile icon={Flame} value={data.weekStreak} label="week streak" tone="text-xp" hot={data.weekStreak > 0} />
        <StatTile icon={CalendarRange} value={data.dayStreak} label="day streak" tone="text-level" />
      </div>

      <div ref={box} className="relative mt-5">
        <div className="flex gap-[3px] overflow-x-auto pb-1" onPointerLeave={() => setHover(null)} role="img" aria-label={`${data.mergedThisYear} merged pull requests in the last year`}>
          {weeks.map((week, w) => (
            <div key={w} className="flex flex-col gap-[3px]">
              {week.map((day, d) =>
                day ? (
                  <span
                    key={d}
                    className={cx(
                      'h-2.5 w-2.5 animate-pop rounded-[2px] transition-transform duration-150 hover:scale-150 hover:ring-1 hover:ring-fg/60',
                      shade(day.count),
                      day.date === today && 'ring-1 ring-accent ring-offset-1 ring-offset-surface',
                    )}
                    style={{ animationDelay: `${w * 12 + d * 8}ms` }}
                    onPointerEnter={point(day)}
                    data-day={day.date}
                  />
                ) : (
                  <span key={d} className="h-2.5 w-2.5" />
                ),
              )}
            </div>
          ))}
        </div>
        {data.mergedThisYear === 0 && (
          <p className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="rounded-full border border-line bg-surface/95 px-3 py-1 text-xs text-muted shadow-sm backdrop-blur">Your first merge lights up a square.</span>
          </p>
        )}
        {hover && <DayTip hover={hover} today={today} />}
      </div>
      <div className="mt-2 flex items-center justify-end gap-3 font-mono text-[10px] text-muted" aria-hidden>
        <span className="flex items-center gap-1">
          less
          {SHADES.map((s) => (
            <span key={s} className={`h-2.5 w-2.5 rounded-[2px] ${s}`} />
          ))}
          more
        </span>
      </div>
    </Card>
  )
}
