import { useEffect, useId, useState } from 'react'
import { Check } from 'lucide-react'
import type { SearchStatus } from '../../types/search'
import { cx } from '../../utils/cx'
import AnimatedSvg from '../ui/AnimatedSvg'

// The fetch, in the order the server runs it
const STAGES: { key: string; label: string; text: string }[] = [
  { key: 'queued', label: 'Queue', text: 'Waiting for a free slot…' },
  { key: 'repos', label: 'Repos', text: 'Finding active repositories…' },
  { key: 'issues', label: 'Issues', text: 'Collecting open, unassigned issues…' },
  { key: 'details', label: 'Health', text: 'Checking repo health and reply times…' },
  { key: 'competition', label: 'Competition', text: 'Checking who else wants them…' },
  { key: 'classify', label: 'Levels', text: 'Sorting issues by level and difficulty…' },
]

const COLS = 12
const ROWS = 2
const TILE = { w: 44, h: 30, dx: 56, dy: 42, x0: -10, y0: 14 }
// Outer columns fade away: there's more of GitHub beyond the edges
const fade = (c: number) => (c === 0 || c === COLS - 1 ? 0.1 : c === 1 || c === COLS - 2 ? 0.35 : 1)
// Tiles that light up as matches, and when (seconds into the 3s sweep); a few more once issues are coming in
const FOUND: [number, number, number][] = [
  [3, 0, 0.7],
  [5, 1, 1.1],
  [7, 1, 1.5],
  [9, 0, 1.9],
]
const MORE_FOUND: [number, number, number][] = [
  [2, 1, 0.5],
  [4, 0, 0.9],
  [6, 0, 1.3],
  [8, 1, 1.7],
  [10, 0, 2.1],
]
const SWEEP = 3

/** A grid of repos with a beam sweeping over it on repeat; matches light up as it passes. Decorative. */
function ScanLoop({ busy }: { busy: boolean }) {
  const beam = useId()
  const found = busy ? [...FOUND, ...MORE_FOUND] : FOUND
  const w = TILE.x0 + COLS * TILE.dx
  return (
    <AnimatedSvg viewBox={`0 0 ${w} ${TILE.y0 * 2 + ROWS * TILE.dy - (TILE.dy - TILE.h)}`} className="h-auto w-full">
      <defs>
        <linearGradient id={beam} x1="0" x2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset="0.85" stopColor="var(--accent)" stopOpacity="0.2" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const c = i % COLS
        const r = Math.floor(i / COLS)
        return (
          <g key={i} transform={`translate(${TILE.x0 + c * TILE.dx} ${TILE.y0 + r * TILE.dy})`} opacity={fade(c)}>
            <rect width={TILE.w} height={TILE.h} rx="7" className="fill-surface stroke-line" strokeWidth="1.5" />
            <rect x="7" y="9" width={14 + ((i * 7) % 12)} height="3.5" rx="1.75" className="fill-line-strong" />
            <rect x="7" y="17" width={9 + ((i * 5) % 10)} height="3" rx="1.5" className="fill-line" />
          </g>
        )
      })}
      {found.map(([c, r, at]) => {
        const t = at / SWEEP
        return (
          <g key={`${c}-${r}`} transform={`translate(${TILE.x0 + c * TILE.dx} ${TILE.y0 + r * TILE.dy})`} opacity="0">
            <animate attributeName="opacity" values="0;0;1;1;0" keyTimes={`0;${t.toFixed(3)};${(t + 0.05).toFixed(3)};0.92;1`} dur={`${SWEEP}s`} repeatCount="indefinite" />
            <rect width={TILE.w} height={TILE.h} rx="7" className="fill-accent-soft stroke-accent" strokeWidth="2" />
            <rect x="7" y="9" width="20" height="3.5" rx="1.75" className="fill-accent" />
            <circle cx={TILE.w - 7} cy="7" r="3" className="fill-success" />
          </g>
        )
      })}
      <g>
        <animateTransform attributeName="transform" type="translate" values={`-20 0;${w + 20} 0`} dur={`${SWEEP}s`} repeatCount="indefinite" />
        <rect x="-60" y="4" width="60" height={ROWS * TILE.dy + 8} fill={`url(#${beam})`} />
        <line x1="0" y1="4" x2="0" y2={ROWS * TILE.dy + 12} className="stroke-accent" strokeWidth="2" strokeLinecap="round" />
      </g>
    </AnimatedSvg>
  )
}

/** "0:42" since the panel appeared. */
function useElapsed() {
  const [start] = useState(() => Date.now())
  const [now, setNow] = useState(start)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const s = Math.floor((now - start) / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** A running GitHub fetch: what it's doing now, how far along it is, and what it has found so far. */
export default function SearchProgress({ status }: { status: SearchStatus }) {
  const at = Math.max(
    0,
    STAGES.findIndex((s) => s.key === (status.step ?? 'queued')),
  )
  const elapsed = useElapsed()
  const repos = status.counts?.repos ?? null
  const issues = status.counts?.issues ?? null

  return (
    <section role="status" aria-label="Scanning GitHub" className="animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
            <span aria-hidden className="relative flex h-2 w-2">
              <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60" />
              <span className="relative h-2 w-2 rounded-full bg-accent" />
            </span>
            // scanning github
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Finding your missions…</h2>
          <p className="mt-1 text-sm text-muted">{status.hasResults ? 'Early results are below and fill in as details arrive.' : 'This can take a minute.'}</p>
        </div>
        <p className="flex items-center gap-3 font-mono text-xs text-muted">
          {(repos !== null || issues !== null) && (
            <span>
              {repos !== null && (
                <>
                  <strong className="text-fg">{repos}</strong> repos
                </>
              )}
              {repos !== null && issues !== null && ' | '}
              {issues !== null && (
                <>
                  <strong className="text-fg">{issues}</strong> issues so far
                </>
              )}
            </span>
          )}
          <span className="rounded-md border border-line px-2 py-0.5 tabular-nums" aria-label={`Elapsed ${elapsed}`}>
            {elapsed}
          </span>
        </p>
      </div>

      {!status.hasResults && (
        <div className="mt-5 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
          <ScanLoop busy={at >= 2} />
        </div>
      )}

      {/* Progress: the current step called out, then the segmented track */}
      <div className="mt-5">
        <p key={at} className="flex animate-fade-up flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
            Step <span className="font-bold text-accent">{at + 1}</span> of {STAGES.length}
          </span>
          <span className="text-lg font-bold">{STAGES[at].label}</span>
          <span className="text-sm text-muted">{STAGES[at].text}</span>
        </p>
        <ol className="mt-3 grid grid-cols-6 gap-1.5" aria-label="Stages">
          {STAGES.map((s, i) => {
            const done = i < at
            const on = i === at
            return (
              <li key={s.key} aria-current={on ? 'step' : undefined}>
                <span aria-hidden className={cx('relative block h-2 overflow-hidden rounded-full', done ? 'bg-accent' : on ? 'bg-accent/30 shadow-[0_0_14px_-2px_var(--accent)]' : 'bg-line')}>
                  {on && (
                    <span
                      className="absolute inset-0 animate-stripes rounded-full"
                      style={{ backgroundImage: 'repeating-linear-gradient(-45deg, var(--accent) 0 6px, transparent 6px 10px)', backgroundSize: '20px 100%' }}
                    />
                  )}
                </span>
                <span
                  className={cx(
                    'mt-2 inline-flex max-w-full items-center gap-1 truncate font-mono text-[10px] uppercase tracking-wider',
                    on ? 'rounded-full bg-accent-soft px-2 py-0.5 font-bold text-accent' : done ? 'text-accent/80' : 'text-muted/70',
                  )}
                >
                  {done && <Check aria-hidden className="h-3 w-3 shrink-0" />}
                  {on && (
                    <span aria-hidden className="relative flex h-1.5 w-1.5 shrink-0">
                      <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-70" />
                      <span className="relative h-1.5 w-1.5 rounded-full bg-accent" />
                    </span>
                  )}
                  {s.label}
                </span>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
