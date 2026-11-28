import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Flame, RefreshCw, Target } from 'lucide-react'
import { fetchGsocMeter, fetchProgress } from '../api/prs'
import { ApiError } from '../api/client'
import UpgradePrompt from './UpgradePrompt'
import Card from './ui/Card'
import ProgressBar from './ui/ProgressBar'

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
    <Card aria-labelledby="gsoc-title" className="flex flex-col">
      <h2 id="gsoc-title" className="flex items-center gap-2 font-bold">
        <Target aria-hidden className="h-4 w-4 text-level" />
        GSoC beginner meter
      </h2>
      {meter.isPending && <p className="mt-2 font-mono text-sm text-muted">Counting…</p>}
      {meter.error instanceof ApiError && <UpgradePrompt error={meter.error} />}
      {m && (
        <>
          <p className={`mt-3 font-mono text-4xl font-bold tabular-nums ${TEXT[m.colour]}`} data-testid="gsoc-count">
            {m.count} / {m.threshold}
          </p>
          <div className="mt-3">
            <ProgressBar value={m.count} max={m.threshold} label="Open-source PRs and issues" fillClassName={COLOUR[m.colour]} fillTestId="gsoc-bar" />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">{m.note}</p>
          <div className="mt-auto flex items-center gap-2 pt-2 text-xs">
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
        </>
      )}
    </Card>
  )
}

/** Contribution heatmap and streaks from merged PRs (plan §13.5). */
export function HeatmapCard() {
  const { data } = useQuery({ queryKey: ['progress'], queryFn: fetchProgress, staleTime: 60_000 })
  if (!data) return null
  // Columns of 7 days (oldest first), starting on the week of the first day
  const first = new Date(`${data.heatmap[0].date}T00:00:00Z`)
  const pad = (first.getUTCDay() + 6) % 7 // Monday-first
  const cells = [...Array.from({ length: pad }, () => null), ...data.heatmap]
  const weeks: (typeof data.heatmap[number] | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))

  return (
    <Card aria-labelledby="heatmap-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="heatmap-title" className="flex items-center gap-2 font-bold">
          <CalendarDays aria-hidden className="h-4 w-4 text-accent" />
          Merged PRs this year
        </h2>
        <p className="flex items-center gap-1 font-mono text-xs text-muted" data-testid="streaks">
          <span>
            {data.mergedThisYear} merged · {data.weekStreak}-week streak ·{' '}
          </span>
          <Flame aria-hidden className={`h-3.5 w-3.5 ${data.dayStreak > 0 ? 'fill-xp/30 text-xp' : ''}`} />
          <span>{data.dayStreak}-day streak</span>
        </p>
      </div>
      <div className="mt-4 flex gap-[3px] overflow-x-auto pb-1" role="img" aria-label={`${data.mergedThisYear} merged pull requests in the last year`}>
        {weeks.map((week, w) => (
          <div key={w} className="flex flex-col gap-[3px]">
            {week.map((day, d) =>
              day ? (
                <span
                  key={d}
                  className={`h-2.5 w-2.5 rounded-[2px] transition-transform duration-150 hover:scale-150 ${shade(day.count)}`}
                  title={`${day.date}: ${day.count} merged${day.points ? `, ${day.points} XP` : ''}`}
                />
              ) : (
                <span key={d} className="h-2.5 w-2.5" />
              ),
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 font-mono text-[10px] text-muted" aria-hidden>
        less
        {SHADES.map((s) => (
          <span key={s} className={`h-2.5 w-2.5 rounded-[2px] ${s}`} />
        ))}
        more
      </div>
    </Card>
  )
}
