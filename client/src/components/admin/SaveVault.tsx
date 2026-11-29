import { useEffect, useState, type ComponentType, type CSSProperties } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Database, Loader2, Radar, ScrollText, ShieldCheck, TriangleAlert, type LucideProps } from 'lucide-react'
import { clearStorage, fetchStorage } from '../../api/account'
import type { ClearResult, ClearTarget, StorageOverview } from '../../types/admin'
import { cx } from '../../utils/cx'
import { plural } from '../../utils/format'

/** "1 entry" / "3 entries" for words where adding an s isn't right. */
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
import { buttonClass } from '../ui/buttonClass'

const SEGMENTS = 32
const DISARM_AFTER_MS = 8000

/** The vault's fill gauge: like a memory card's block meter, one block per 1/32 of the free tier. */
function Gauge({ s }: { s: StorageOverview }) {
  if (s.usedMb === null || s.pct === null) return <p className="mt-6 text-sm text-muted">The database size isn't available right now.</p>
  const filled = s.usedMb > 0 ? Math.max(1, Math.ceil((s.pct / 100) * SEGMENTS)) : 0
  const tone = s.pct >= 80 ? 'bg-danger' : s.pct >= 60 ? 'bg-warn' : 'bg-success'
  return (
    <div className="mt-6">
      <div role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, s.pct)} aria-label={`Database storage: ${s.usedMb.toFixed(2)} MB of ${s.freeTierMb} MB used, ${s.pct}%`} className="flex gap-1">
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={cx('h-5 flex-1 rounded-[3px]', i < filled ? cx(tone, 'animate-pop') : 'border border-dashed border-line')}
            style={i < filled ? ({ animationDelay: `${i * 25}ms` } as CSSProperties) : undefined}
          />
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-2 font-mono text-xs text-muted">
        <span className="font-semibold text-fg">{s.usedMb.toFixed(2)} MB</span>
        <span>of {s.freeTierMb} MB free tier</span>
        <span aria-hidden className="text-line-strong">|</span>
        <span>{s.pct}% used</span>
      </p>
    </div>
  )
}

type Slot = {
  target: ClearTarget
  name: string
  icon: ComponentType<LucideProps>
  tone: string
  /** What is stored now */
  holds: (s: StorageOverview) => string
  /** What clearing does, in plain words */
  effect: string
  /** True when there's nothing to clear */
  empty: (s: StorageOverview) => boolean
  /** Waits for running searches (it would race the fetch job) */
  waitsForSearches: boolean
}

const SLOTS: Slot[] = [
  {
    target: 'searches',
    name: 'Search cache',
    icon: Radar,
    tone: 'bg-accent-soft text-accent',
    holds: (s) => count(s.searches, 'cached search', 'cached searches'),
    effect: "Each search fetches fresh from GitHub the next time a player runs it (that uses one of the player's daily fresh searches). Repos and issues stay.",
    empty: (s) => s.searches === 0,
    waitsForSearches: true,
  },
  {
    target: 'catalog',
    name: 'Repos and issues',
    icon: Database,
    tone: 'bg-level-soft text-level',
    holds: (s) => `${plural(s.repos, 'repo')} | ${plural(s.issues, 'issue')} | ${s.trackedIssues} tracked`,
    effect: 'Deletes every stored repo and issue, and the search cache with them. Issues players track stay, with their repos. Explore and Dashboard picks fill up again as players search.',
    empty: (s) => s.repos === 0 && s.issues === 0 && s.searches === 0,
    waitsForSearches: true,
  },
  {
    target: 'incidents',
    name: 'Incident log',
    icon: ScrollText,
    tone: 'bg-warn-soft text-warn',
    holds: (s) => count(s.incidents, 'entry', 'entries'),
    effect: "Empties Errors and downtime, and today's error and downtime counts start over. Daily reports already written stay.",
    empty: (s) => s.incidents === 0,
    waitsForSearches: false,
  },
]

/** "3 searches | 120 issues | 14 repos" from what a clear removed. */
function removedText(r: ClearResult['removed']) {
  const parts = [
    r.searches !== undefined && count(r.searches, 'search', 'searches'),
    r.issues !== undefined && plural(r.issues, 'issue'),
    r.repos !== undefined && plural(r.repos, 'repo'),
    r.incidents !== undefined && count(r.incidents, 'entry', 'entries'),
  ].filter(Boolean)
  return parts.join(' | ')
}

/** One save slot: what it holds, what clearing does, and a clear that has to be armed, then confirmed. */
function SlotRow({ slot, storage }: { slot: Slot; storage: StorageOverview }) {
  const queryClient = useQueryClient()
  const [armed, setArmed] = useState(false)
  const clear = useMutation({
    mutationFn: () => clearStorage(slot.target),
    onSuccess: (res) => {
      queryClient.setQueryData(['admin-storage'], res.storage)
      void queryClient.invalidateQueries({ queryKey: ['admin-control'] }) // its counts and incidents changed
    },
    onSettled: () => setArmed(false),
  })

  // An armed clear disarms itself if it isn't confirmed soon (nothing stays one click from deleting)
  useEffect(() => {
    if (!armed) return
    const id = setTimeout(() => setArmed(false), DISARM_AFTER_MS)
    return () => clearTimeout(id)
  }, [armed])

  const blocked = slot.waitsForSearches && storage.runningSearches > 0
  const empty = slot.empty(storage)
  const Icon = slot.icon

  return (
    <li className={cx('flex flex-col gap-3 px-4 py-4 transition-colors sm:flex-row sm:items-center sm:gap-4', armed && 'bg-danger-soft/40')}>
      <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', slot.tone)}>
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold">{slot.name}</span>
          <span className="font-mono text-[11px] text-muted">{slot.holds(storage)}</span>
        </p>
        <p className="mt-0.5 max-w-2xl text-sm text-muted">{slot.effect}</p>
        <div aria-live="polite" className="text-xs">
          {clear.isSuccess && !armed && (
            <p className="mt-1.5 inline-flex animate-fade-in items-center gap-1.5 font-semibold text-success">
              <span className="grid h-4 w-4 animate-pop place-items-center rounded-full bg-success text-bg">
                <Check aria-hidden className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
              Cleared {removedText(clear.data.removed)}
            </p>
          )}
          {clear.isError && (
            <p role="alert" className="mt-1.5 inline-flex items-center gap-1.5 font-semibold text-danger">
              <TriangleAlert aria-hidden className="h-3.5 w-3.5" />
              {(clear.error as Error).message}
            </p>
          )}
          {blocked && !clear.isPending && <p className="mt-1.5 text-warn">A search is fetching from GitHub right now. Clear this once it finishes.</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:justify-end">
        {clear.isPending ? (
          <span role="status" className="inline-flex items-center gap-1.5 font-mono text-xs text-muted">
            <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> Clearing…
          </span>
        ) : armed ? (
          <>
            <button type="button" onClick={() => setArmed(false)} className={buttonClass('ghost', 'sm')}>
              Cancel
            </button>
            <button type="button" autoFocus onClick={() => clear.mutate()} className={buttonClass('danger', 'sm', 'animate-pop bg-danger text-white')}>
              Yes, clear {slot.name.toLowerCase()}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setArmed(true)} disabled={blocked || empty} className={buttonClass('danger', 'sm')}>
            {empty ? 'Empty' : 'Clear'}
          </button>
        )}
      </div>
    </li>
  )
}

/**
 * Admin: the Save vault. How full the database is, and the stored data an admin can clear
 * (search cache, repos and issues, incident log). Player accounts, claims, pull requests and XP are never touched.
 */
export default function SaveVault() {
  const storage = useQuery({ queryKey: ['admin-storage'], queryFn: fetchStorage, staleTime: 30_000, refetchOnWindowFocus: false, retry: false })
  const s = storage.data

  return (
    <section aria-labelledby="vault-title">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// save vault | stored data</p>
      <h2 id="vault-title" className="mt-2 text-3xl font-bold tracking-tight">
        Save <span className="text-accent">vault</span>
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        What the database holds, and what you can clear to free space or start fresh. Player accounts, tracked issues, pull requests and XP are never touched.
      </p>

      {storage.isError ? (
        <p role="alert" className="mt-6 flex items-center gap-2 text-sm text-danger">
          <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
          Couldn't read the vault: {(storage.error as Error).message}
        </p>
      ) : !s ? (
        <p role="status" className="mt-6 inline-flex items-center gap-2 font-mono text-xs text-muted">
          <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> Opening the vault…
        </p>
      ) : (
        <>
          <Gauge s={s} />
          <ul className="mt-6 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {SLOTS.map((slot) => (
              <SlotRow key={slot.target} slot={slot} storage={s} />
            ))}
          </ul>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
            <ShieldCheck aria-hidden className="h-3.5 w-3.5 text-success" />
            Each clear asks you to confirm, and disarms itself after a few seconds.
          </p>
        </>
      )}
    </section>
  )
}
