import type { CSSProperties, ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleHelp, Flag, GitBranch, GitMerge, Loader2, RefreshCw, Zap } from 'lucide-react'
import { checkClaims } from '../../api/claims'
import { ApiError } from '../../api/client'
import { syncPrs } from '../../api/prs'
import { cx } from '../../utils/cx'
import { ago, plural } from '../../utils/format'
import UpgradePrompt from '../plans/UpgradePrompt'
import { buttonClass } from '../ui/buttonClass'
import CountUp from '../ui/CountUp'
import Tooltip from '../ui/Tooltip'
import { usePlan } from '../../hooks/useMe'
import { PrRaceArt } from './art'

const at = (i: number) => ({ '--i': i }) as CSSProperties
const LIMIT_CODES = ['QUOTA_EXCEEDED', 'PLAN_LIMIT'] // UpgradePrompt explains these

/** How fresh the last sync is: within the hour, within the day, or older (or never). */
function freshness(lastSync: string | null): 'fresh' | 'today' | 'stale' {
  if (!lastSync) return 'stale'
  const hours = (Date.now() - Date.parse(lastSync)) / 3_600_000
  return hours < 1 ? 'fresh' : hours < 24 ? 'today' : 'stale'
}
const FRESH = { fresh: 'bg-success shadow-[0_0_6px_var(--success)]', today: 'bg-accent', stale: 'bg-warn' }

/** One HUD counter: a label, a big value, and a small line under it. */
function Counter({ label, sr, value, sub, tone = 'text-fg', icon }: { label: string; sr: string; value: ReactNode; sub: ReactNode; tone?: string; icon: ReactNode }) {
  return (
    <li aria-label={sr} className="min-w-0">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className={cx('mt-2 flex h-9 items-center gap-2 font-mono text-3xl font-bold tabular-nums', tone)}>
        {icon}
        {value}
      </p>
      <p className="mt-1 text-xs text-muted">{sub}</p>
    </li>
  )
}

/** Race slots as pips: one per slot your plan allows, lit for each claim you're working on. */
function Pips({ active, limit }: { active: number; limit: number }) {
  return (
    <span aria-hidden className="flex items-end gap-1">
      {Array.from({ length: limit }, (_, i) => (
        <span key={i} className={cx('h-7 w-2 rounded-sm', i < active ? 'bg-accent shadow-[0_0_8px_-2px_var(--accent)]' : 'bg-surface-2 ring-1 ring-line ring-inset')} />
      ))}
    </span>
  )
}

/**
 * The Tracker's opening: the promise, three counters (slots, XP on the line, races won), Sync and the guide,
 * and on the right the race every PR runs: gates, the merge line, and the XP it pays.
 */
export default function TrackerHero({
  active,
  limit,
  onTheLine,
  finished,
  xpWon,
  lastSync,
  checking = false,
  onGuide,
}: {
  active: number
  limit: number | null
  /** XP the running races are worth */
  onTheLine: number
  finished: number
  xpWon: number
  lastSync: string | null
  /** The automatic GitHub check is running */
  checking?: boolean
  onGuide: () => void
}) {
  const queryClient = useQueryClient()
  const sync = useMutation({
    // Look for proof of every step first (it also finds PRs that only mention the issue), then sync the PRs
    mutationFn: async () => {
      await checkClaims(true).catch(() => null)
      return syncPrs()
    },
    onSuccess: () => ['prs', 'claims', 'me', 'plan', 'suggestions', 'progress'].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] })),
  })
  const plan = usePlan()
  const syncLimit = plan.data?.limits.prSyncsPerDay
  const syncsLeft = plan.data && syncLimit != null ? Math.max(0, syncLimit - plan.data.usage.prSyncs) : null
  const won = sync.data ? sync.data.merged.reduce((t, m) => t + m.points, 0) : 0
  const pips = limit !== null && limit <= 10

  return (
    <section aria-labelledby="tracker-title" className="grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:items-stretch">
      <div className="stagger min-w-0">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted" style={at(0)}>
          // race control | from claim to merge
        </p>
        <h1 id="tracker-title" className="mt-3 text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl" style={at(1)}>
          Race to the <span className="text-success">merge</span>.
        </h1>
        <p className="mt-4 max-w-xl text-lg text-muted" style={at(2)}>
          Every claim is a branch. We check each step on GitHub for you, and a merge wins the <span className="font-semibold text-xp">XP</span>.
        </p>

        <ul className="mt-8 grid grid-cols-3 gap-6 border-t border-line pt-6" style={at(3)}>
          <Counter
            label="Slots"
            sr={limit === null ? `${active} active, no limit` : `${active} of ${limit} slots in use`}
            icon={pips ? <Pips active={active} limit={limit!} /> : <GitBranch aria-hidden className="h-6 w-6 text-accent" />}
            value={pips ? null : limit === null ? '∞' : active}
            sub={limit === null ? `${active} active | no limit` : `${active} of ${limit} in use`}
          />
          <Counter
            label="On the line"
            sr={`${onTheLine} XP on the line`}
            icon={<Zap aria-hidden className="h-6 w-6 fill-xp text-xp" />}
            value={<CountUp value={onTheLine} />}
            sub="if every race merges"
            tone="text-xp"
          />
          <Counter label="Won" sr={`${finished} won`} icon={<Flag aria-hidden className="h-6 w-6 text-success" />} value={finished} sub={`${xpWon.toLocaleString()} XP earned`} />
        </ul>

        <div className="relative z-20 mt-8 flex flex-wrap items-center gap-3" style={at(4)}>
          <Tooltip
            content={
              <>
                <span className="block font-semibold">Sync all your PRs</span>
                <span className="block text-muted">Fetches your pull requests from GitHub, moves every race along, and adds XP for new merges. Uses one of today's syncs.</span>
              </>
            }
          >
            <button type="button" onClick={() => sync.mutate()} disabled={sync.isPending} className={buttonClass('primary', 'lg', 'group')}>
              {sync.isPending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <RefreshCw aria-hidden className="h-4 w-4 transition-transform duration-500 group-hover:rotate-180" />}
              {sync.isPending ? 'Syncing…' : 'Sync now'}
            </button>
          </Tooltip>
          <button type="button" onClick={onGuide} className={buttonClass('secondary', 'lg')}>
            <CircleHelp aria-hidden className="h-4 w-4" /> How it works
          </button>
        </div>
        {/* Sync status, as two quiet chips: how fresh your races are, and today's syncs left (the button's tooltip says what Sync does) */}
        <ul className="mt-4 flex flex-wrap items-center gap-2 font-mono text-[11px]" style={at(5)} aria-label="Sync status" data-testid="sync-status">
          <li className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2/50 px-2.5 py-1 text-muted">
            <span aria-hidden className="relative flex h-2 w-2">
              {checking && <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-70" />}
              <span className={cx('relative h-2 w-2 rounded-full', checking ? 'bg-accent' : FRESH[freshness(lastSync)])} />
            </span>
            {checking ? 'checking GitHub for proof…' : lastSync ? `synced ${ago(lastSync)}` : 'not synced yet'}
          </li>
          {syncsLeft !== null && (
            <li className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1', syncsLeft === 0 ? 'border-warn/40 bg-warn-soft/40 text-warn' : 'border-line bg-surface-2/50 text-muted')}>
              <RefreshCw aria-hidden className="h-3 w-3" />
              <span>
                <strong className={cx('font-bold', syncsLeft > 0 && 'text-fg')}>{syncsLeft}</strong> of {syncLimit} syncs left today
              </span>
            </li>
          )}
        </ul>

        <div className="mt-4 space-y-2 empty:mt-0" aria-live="polite">
          <UpgradePrompt error={sync.error} />
          {sync.isError && !(sync.error instanceof ApiError && LIMIT_CODES.includes(sync.error.code)) && (
            <p role="alert" className="text-sm text-danger">
              Couldn't sync: {(sync.error as Error).message}
            </p>
          )}
          {sync.data && (
            <p role="status" className="inline-flex animate-fade-up items-center gap-1.5 text-sm font-semibold text-success">
              <GitMerge aria-hidden className="h-4 w-4" />
              {sync.data.merged.length === 0
                ? 'Up to date. No new merges.'
                : `${plural(sync.data.merged.length, 'new merge')}, +${won} XP.${sync.data.merged.some((m) => m.leveledUp) ? ` Level up! You're now L${sync.data.level}.` : ''}`}
            </p>
          )}
        </div>
      </div>

      {/* A broadcast frame: corner brackets and a soft glow, as tall as the column beside it */}
      <div className="relative flex min-h-80 animate-fade-up flex-col lg:h-full" style={{ animationDelay: '200ms' }}>
        <span aria-hidden className="pointer-events-none absolute inset-6 -z-10 rounded-[40%] bg-accent-soft opacity-60 blur-3xl" />
        {['top-0 left-0 border-t-2 border-l-2 rounded-tl-xl', 'top-0 right-0 border-t-2 border-r-2 rounded-tr-xl', 'bottom-0 left-0 border-b-2 border-l-2 rounded-bl-xl', 'bottom-0 right-0 border-b-2 border-r-2 rounded-br-xl'].map((c) => (
          <span key={c} aria-hidden className={cx('pointer-events-none absolute h-7 w-7 border-accent', c)} />
        ))}
        <div className="flex items-center justify-between gap-3 px-6 pt-5 font-mono text-[11px] uppercase tracking-[0.14em]">
          <span className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-2.5 py-0.5 font-bold text-accent">
            <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            race track
          </span>
          <span className="text-muted">every merge pays XP</span>
        </div>
        <div className="flex flex-1 items-center px-5 py-4">
          <PrRaceArt />
        </div>
        <p className="px-6 pb-5 text-xs text-muted">Each claim runs the same gates. Changes asked at review just means one more lap.</p>
      </div>
    </section>
  )
}
