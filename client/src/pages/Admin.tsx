import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { fetchAdminUsers, fetchControl } from '../api/account'
import DailyLog from '../components/admin/DailyLog'
import Incidents from '../components/admin/Incidents'
import Players from '../components/admin/Players'
import SaveVault from '../components/admin/SaveVault'
import { StatusLight } from '../components/admin/status'
import { STATUS, formatWhen } from '../components/admin/statusFormat'
import SystemChecks from '../components/admin/SystemChecks'
import TodaySoFar from '../components/admin/TodaySoFar'
import Skeleton from '../components/dashboard/Skeleton'
import Reveal from '../components/ui/Reveal'
import { buttonClass } from '../components/ui/buttonClass'
import Tooltip from '../components/ui/Tooltip'
import type { ControlData } from '../types/admin'
import { cx } from '../utils/cx'
import { useNow } from '../hooks/useNow'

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

const SHOWN_PROBLEMS = 2
const CHIP = 'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap'
/** Smooth-scrolls to a part of the page (the status chips jump to their checks). */
const scrollTo = (selector: string, block: ScrollLogicalPosition = 'center') => document.querySelector(selector)?.scrollIntoView({ behavior: 'smooth', block })

/**
 * The status banner, the same height at every width.
 * Top row: the title, and Refresh with the data's age under it (a refresh note takes that line for a moment).
 * Status strip: the overall light, the two worst checks that aren't ok, and "+N more" for the rest (its tooltip
 * lists them; clicking it goes to System checks, which shows every check).
 */
function StatusHeader({ data, refreshing, onRefresh, note }: { data: ControlData | undefined; refreshing: boolean; onRefresh: () => void; note: string | null }) {
  const age = useAge(data?.generatedAt)
  const overall = data?.overall
  const s = overall ? STATUS[overall] : null
  // Worst first (down before needs attention); the strip shows two and counts the rest
  const problems = (data?.checks.filter((c) => c.status !== 'ok') ?? []).sort((a, b) => Number(b.status === 'down') - Number(a.status === 'down'))
  const shown = problems.slice(0, SHOWN_PROBLEMS)
  const hidden = problems.slice(SHOWN_PROBLEMS)
  const failed = note?.startsWith("Couldn't") ?? false

  return (
    <header className={cx('relative rounded-3xl border bg-surface', s && overall !== 'ok' ? s.border : 'border-line')}>
      <div
        aria-hidden
        className="absolute inset-0 rounded-[inherit]"
        style={{ backgroundImage: `radial-gradient(circle at 0% 0%, var(${overall === 'down' ? '--danger-soft' : overall === 'warn' ? '--warn-soft' : '--success-soft'}), transparent 45%)` }}
      />

      {/* Title | Refresh and the data's age. One row at every width (Refresh shrinks to its icon on phones). */}
      <div className="relative flex items-center justify-between gap-4 px-5 pt-5 pb-4 sm:px-8 sm:pt-7 sm:pb-5">
        <div className="min-w-0">
          <p className="truncate font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// control center | admin only</p>
          <h1 className="mt-1.5 truncate text-3xl font-bold tracking-tight sm:text-4xl">
            Control <span className="text-accent">center</span>
          </h1>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <Tooltip align="end" content="Nothing updates on its own: the page checks when it opens and when you press Refresh.">
            <button type="button" onClick={onRefresh} disabled={refreshing} className={buttonClass('primary', 'md', 'group max-sm:px-2.5')}>
              <RefreshCw aria-hidden className={cx('h-4 w-4 transition-transform duration-500', refreshing ? 'animate-spin' : 'group-hover:rotate-180')} />
              <span className="max-sm:sr-only">{refreshing ? 'Checking…' : 'Refresh'}</span>
            </button>
          </Tooltip>
          {/* One line, always: the data's age, or for a moment what Refresh found */}
          <p aria-live="polite" className="h-4 font-mono text-[11px] leading-4 whitespace-nowrap">
            {note ? (
              <span key={note} className={cx('block max-w-[9rem] animate-fade-in truncate font-semibold sm:max-w-[20rem]', failed ? 'text-danger' : 'text-warn')}>
                {note}
              </span>
            ) : (
              data && (
                <span className="text-muted">
                  <span className="max-sm:hidden">Data from {formatWhen(data.generatedAt)} | </span>
                  {age}
                </span>
              )
            )}
          </p>
        </div>
      </div>

      {/* The status strip. Wide screens: one row. Phones: the headline, then the problems row. Never more. */}
      <div role="status" className="relative grid items-center gap-x-5 gap-y-2 rounded-b-3xl border-t border-line/70 bg-bg/30 px-5 py-3 sm:px-8 md:grid-cols-[auto_minmax(0,1fr)]">
        {data && s && overall ? (
          <p className={cx('flex items-center gap-2.5 font-bold whitespace-nowrap', s.text)}>
            <StatusLight status={overall} size="lg" />
            {HEADLINE[overall]}
          </p>
        ) : (
          <p className="font-mono text-sm text-muted">Checking every system…</p>
        )}

        {problems.length > 0 && (
          <ul
            aria-label="Checks that need a look"
            className="flex min-w-0 items-center gap-2"
          >
            {shown.map((c) => (
              <li key={c.id} className="max-w-[15rem] min-w-0">
                <a
                  href={`#check-${c.id}`}
                  onClick={(e) => {
                    e.preventDefault()
                    scrollTo(`[data-testid="check-${c.id}"]`)
                  }}
                  className={cx(CHIP, 'max-w-full transition-colors hover:bg-surface', STATUS[c.status].border, STATUS[c.status].text)}
                >
                  <StatusLight status={c.status} />
                  <span className="truncate">
                    {c.name}: {c.headline}
                  </span>
                </a>
              </li>
            ))}
            {hidden.length > 0 && (
              <li className="shrink-0">
                <Tooltip
                  align="end"
                  content={
                    <ul className="space-y-1">
                      {hidden.map((c) => (
                        <li key={c.id} className="flex items-center gap-1.5">
                          <StatusLight status={c.status} />
                          <span>
                            <span className="font-semibold">{c.name}:</span> {c.headline}
                          </span>
                        </li>
                      ))}
                    </ul>
                  }
                >
                  <a
                    href="#checks-title"
                    aria-label={`${hidden.length} more ${hidden.length === 1 ? 'check needs' : 'checks need'} a look: ${hidden.map((c) => c.name).join(', ')}. Show all checks`}
                    onClick={(e) => {
                      e.preventDefault()
                      scrollTo('#checks-title', 'start')
                    }}
                    className={cx(
                      CHIP,
                      'bg-surface/60 transition-colors hover:bg-surface',
                      hidden.some((c) => c.status === 'down') ? cx(STATUS.down.border, STATUS.down.text) : cx(STATUS.warn.border, STATUS.warn.text),
                    )}
                  >
                    +{hidden.length} more
                  </a>
                </Tooltip>
              </li>
            )}
          </ul>
        )}
      </div>
    </header>
  )
}

/**
 * The admin control center, in order: system checks and incidents (health), today so far and the daily log
 * (activity), players (and Pro grants), then the Save vault (clearing stored data).
 * Loads once (the server may reuse data up to 5 minutes old) and refreshes only on the button.
 */
export default function Admin() {
  const queryClient = useQueryClient()
  const control = useQuery({ queryKey: ['admin-control'], queryFn: () => fetchControl(false), staleTime: Infinity, refetchOnWindowFocus: false, retry: false })
  const users = useQuery({ queryKey: ['admin-users'], queryFn: fetchAdminUsers, staleTime: Infinity, refetchOnWindowFocus: false })
  const [refreshing, setRefreshing] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const now = useNow()
  const data = control.data

  // A refresh note borrows the data-age line under Refresh for a few seconds, then gives it back
  useEffect(() => {
    if (!note) return
    const id = setTimeout(() => setNote(null), 6000)
    return () => clearTimeout(id)
  }, [note])

  async function refresh() {
    setRefreshing(true)
    setNote(null)
    try {
      const [fresh] = await Promise.all([fetchControl(true), queryClient.refetchQueries({ queryKey: ['admin-users'] })])
      queryClient.setQueryData(['admin-control'], fresh)
      if (fresh.cached) setNote('Checked seconds ago | try again soon')
    } catch (err) {
      setNote(`Couldn't refresh: ${(err as Error).message}`)
    } finally {
      setRefreshing(false)
    }
  }

  const yesterday = data?.history.find((r) => r.day === new Date(now - 86_400_000).toISOString().slice(0, 10))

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
            {/* Health first (what's wrong, and the incidents behind it), then activity */}
            <SystemChecks checks={data.checks} />
            <Reveal early>
              <Incidents incidents={data.incidents} />
            </Reveal>
            <Reveal early>
              <TodaySoFar today={data.today} yesterday={yesterday} />
            </Reveal>
            <Reveal early>
              <DailyLog history={data.history} />
            </Reveal>
          </>
        )
      )}

      <Reveal early>
        <Players users={users} overview={data?.players ?? null} />
      </Reveal>

      <Reveal early>
        <SaveVault />
      </Reveal>
    </div>
  )
}
