import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { fetchAdminUsers, fetchControl } from '../api/account'
import DailyLog from '../components/admin/DailyLog'
import Incidents from '../components/admin/Incidents'
import Players from '../components/admin/Players'
import { STATUS, StatusLight, formatWhen } from '../components/admin/status'
import SystemChecks from '../components/admin/SystemChecks'
import TodaySoFar from '../components/admin/TodaySoFar'
import Skeleton from '../components/dashboard/Skeleton'
import Reveal from '../components/ui/Reveal'
import { buttonClass } from '../components/ui/buttonClass'
import type { ControlData } from '../types/admin'
import { cx } from '../utils/cx'

const HEADLINE = { ok: 'All systems operational', warn: 'Something needs attention', down: 'Something is down' }

/** "just now", "3 min ago", ticking so the age of the data stays honest. */
function useAge(iso: string | undefined) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(id)
  }, [])
  if (!iso) return ''
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  return s < 30 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`
}

/** The status banner: one overall light, what's not ok, when the data is from, and the Refresh button. */
function StatusHeader({ data, refreshing, onRefresh, note }: { data: ControlData | undefined; refreshing: boolean; onRefresh: () => void; note: string | null }) {
  const age = useAge(data?.generatedAt)
  const overall = data?.overall
  const s = overall ? STATUS[overall] : null
  const problems = data?.checks.filter((c) => c.status !== 'ok') ?? []

  return (
    <header className={cx('relative overflow-hidden rounded-3xl border bg-surface p-6 sm:p-8', s && overall !== 'ok' ? s.border : 'border-line')}>
      <div
        aria-hidden
        className="absolute inset-0"
        style={{ backgroundImage: `radial-gradient(circle at 0% 0%, var(${overall === 'down' ? '--danger-soft' : overall === 'warn' ? '--warn-soft' : '--success-soft'}), transparent 45%)` }}
      />
      <div className="relative flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// control center | admin only</p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">
            Control <span className="text-accent">center</span>
          </h1>
          {data && s && overall ? (
            <div className="mt-5" role="status">
              <p className={cx('flex items-center gap-3 text-xl font-bold', s.text)}>
                <StatusLight status={overall} size="lg" />
                {HEADLINE[overall]}
              </p>
              {problems.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {problems.map((c) => (
                    <li key={c.id}>
                      <a
                        href={`#check-${c.id}`}
                        onClick={(e) => {
                          e.preventDefault()
                          document.querySelector(`[data-testid="check-${c.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                        }}
                        className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-surface', STATUS[c.status].border, STATUS[c.status].text)}
                      >
                        <StatusLight status={c.status} />
                        {c.name}: {c.headline}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="mt-5 font-mono text-sm text-muted">Checking every system…</p>
          )}
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button type="button" onClick={onRefresh} disabled={refreshing} className={buttonClass('primary', 'md', 'group')}>
            <RefreshCw aria-hidden className={cx('h-4 w-4 transition-transform duration-500', refreshing ? 'animate-spin' : 'group-hover:rotate-180')} />
            {refreshing ? 'Checking…' : 'Refresh'}
          </button>
          {data && (
            <p className="font-mono text-[11px] text-muted sm:text-right">
              Data from {formatWhen(data.generatedAt)} | {age}
            </p>
          )}
          <p className="max-w-56 text-[11px] text-muted sm:text-right">Nothing updates on its own: the page checks when it opens and when you press Refresh.</p>
          {note && <p className="animate-fade-up text-[11px] font-semibold text-warn sm:text-right">{note}</p>}
        </div>
      </div>
    </header>
  )
}

/**
 * The admin control center: read-only. System checks, today so far, the daily log, incidents and players.
 * Loads once (the server may reuse data up to 5 minutes old) and refreshes only on the button.
 */
export default function Admin() {
  const queryClient = useQueryClient()
  const control = useQuery({ queryKey: ['admin-control'], queryFn: () => fetchControl(false), staleTime: Infinity, refetchOnWindowFocus: false, retry: false })
  const users = useQuery({ queryKey: ['admin-users'], queryFn: fetchAdminUsers, staleTime: Infinity, refetchOnWindowFocus: false })
  const [refreshing, setRefreshing] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const data = control.data

  async function refresh() {
    setRefreshing(true)
    setNote(null)
    try {
      const [fresh] = await Promise.all([fetchControl(true), queryClient.refetchQueries({ queryKey: ['admin-users'] })])
      queryClient.setQueryData(['admin-control'], fresh)
      if (fresh.cached) setNote('Checked a few seconds ago, so that result is shown. Try again in a moment.')
    } catch (err) {
      setNote(`Couldn't refresh: ${(err as Error).message}`)
    } finally {
      setRefreshing(false)
    }
  }

  const yesterday = data?.history.find((r) => r.day === new Date(Date.now() - 86_400_000).toISOString().slice(0, 10))

  return (
    <div className="flex flex-col gap-[clamp(3rem,6vw,5rem)]">
      <StatusHeader data={data} refreshing={refreshing} onRefresh={refresh} note={note} />

      {control.isError && (
        <p role="alert" className="flex items-center gap-2 rounded-2xl border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
          <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
          Couldn't load the control center: {(control.error as Error).message}
        </p>
      )}

      {control.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading checks…">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      ) : (
        data && (
          <>
            <SystemChecks checks={data.checks} />
            <Reveal early>
              <TodaySoFar today={data.today} yesterday={yesterday} />
            </Reveal>
            <Reveal early>
              <DailyLog history={data.history} />
            </Reveal>
            <Reveal early>
              <Incidents incidents={data.incidents} />
            </Reveal>
          </>
        )
      )}

      <Reveal early>
        <Players users={users} overview={data?.players ?? null} />
      </Reveal>
    </div>
  )
}
