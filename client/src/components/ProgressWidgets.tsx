import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchGsocMeter, fetchProgress } from '../api/prs'
import { ApiError } from '../api/client'
import UpgradePrompt from './UpgradePrompt'

const card = 'rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900'
const COLOUR = { green: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-rose-500' }
const shade = (count: number) =>
  count === 0 ? 'bg-slate-100 dark:bg-slate-800' : count === 1 ? 'bg-emerald-300' : count === 2 ? 'bg-emerald-500' : 'bg-emerald-700'

/** GSoC beginner meter (plan §13.4). */
export function GsocMeterCard() {
  const queryClient = useQueryClient()
  const meter = useQuery({ queryKey: ['gsoc'], queryFn: () => fetchGsocMeter(false), retry: false, staleTime: 60 * 60_000 })
  const refresh = useMutation({ mutationFn: () => fetchGsocMeter(true), onSuccess: (data) => queryClient.setQueryData(['gsoc'], data) })
  const m = refresh.data ?? meter.data

  return (
    <section aria-labelledby="gsoc-title" className={card}>
      <h2 id="gsoc-title" className="font-bold">
        GSoC beginner meter
      </h2>
      {meter.isPending && <p className="mt-2 text-sm text-slate-500">Counting…</p>}
      {meter.error instanceof ApiError && <UpgradePrompt error={meter.error} />}
      {m && (
        <>
          <p className="mt-2 text-3xl font-extrabold tabular-nums" data-testid="gsoc-count">
            {m.count} / {m.threshold}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-label="Open-source PRs and issues" aria-valuemin={0} aria-valuemax={m.threshold} aria-valuenow={Math.min(m.count, m.threshold)}>
            <div className={`h-full ${COLOUR[m.colour]}`} style={{ width: `${Math.min(100, (m.count / m.threshold) * 100)}%` }} data-testid="gsoc-bar" />
          </div>
          <p className="mt-2 text-xs text-slate-500">{m.note}</p>
          <div className="mt-2 flex items-center gap-2 text-xs">
            {m.stale && (
              <button type="button" onClick={() => refresh.mutate()} disabled={refresh.isPending} className="rounded-md border border-slate-300 px-2 py-0.5 dark:border-slate-700">
                Refresh
              </button>
            )}
            {m.quotaExceeded && <span className="text-amber-700">Refreshes used up for today.</span>}
          </div>
        </>
      )}
    </section>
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
    <section aria-labelledby="heatmap-title" className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="heatmap-title" className="font-bold">
          Merged PRs this year
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="streaks">
          {data.mergedThisYear} merged · {data.weekStreak}-week streak · {data.dayStreak}-day streak
        </p>
      </div>
      <div className="mt-3 flex gap-[3px] overflow-x-auto" role="img" aria-label={`${data.mergedThisYear} merged pull requests in the last year`}>
        {weeks.map((week, w) => (
          <div key={w} className="flex flex-col gap-[3px]">
            {week.map((day, d) =>
              day ? <span key={d} className={`h-2.5 w-2.5 rounded-sm ${shade(day.count)}`} title={`${day.date}: ${day.count} merged${day.points ? `, ${day.points} XP` : ''}`} /> : <span key={d} className="h-2.5 w-2.5" />,
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
