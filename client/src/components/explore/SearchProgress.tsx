import { useEffect, useId, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import type { FeedPreview } from '../../types/feed'
import type { SearchFilters, SearchStatus } from '../../types/search'
import { cx } from '../../utils/cx'
import TechLogo from '../settings/TechLogo'
import AnimatedSvg from '../ui/AnimatedSvg'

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


/** "0:42" since the panel appeared; stops counting once `stopped`. */
function useElapsed(stopped: boolean) {
  const [start] = useState(() => Date.now())
  const [now, setNow] = useState(start)
  useEffect(() => {
    if (stopped) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [stopped])
  const s = Math.floor((now - start) / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** A number in the step card. */
const N = ({ children }: { children: ReactNode }) => <span className="text-accent tabular-nums">{children}</span>
const kStars = (n: number) => (n >= 1000 ? `${n / 1000}k` : String(n))
const listOf = (items: string[], and = 'and') => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${and} ${items.at(-1)}`)
const fmt = (n: number) => n.toLocaleString()

/**
 * How the repo search narrowed down, in words that always add up (on GitHub ≥ read ≥ kept): "GitHub has 3,400+ matching
 * repos. We read the 180 most-starred and kept 45, spread from small to big." Equal steps are said once.
 */
function reposStory(onGitHub: number | null, seen: number | null, kept: number): string {
  if (!seen) return ''
  const total = Math.max(onGitHub ?? 0, seen)
  const keptPart = kept < seen ? `kept ${fmt(kept)}, spread from small to big.` : 'kept all of them.'
  return total > seen ? `GitHub has ${fmt(total)}+ matching repos. We read the ${fmt(seen)} most-starred and ${keptPart} ` : `GitHub matched ${fmt(seen)} repos and we ${keptPart} `
}

// The fetch, in the order the server runs it
const STEPS = [
  { key: 'queued', label: 'Queue' },
  { key: 'repos', label: 'Repos' },
  { key: 'issues', label: 'Issues' },
  { key: 'details', label: 'Health' },
  { key: 'competition', label: 'Competition' },
  { key: 'classify', label: 'Levels' },
]

interface CardContext {
  p: FeedPreview | undefined
  search: SearchFilters
  level: number | null
  healthName: string
}

/**
 * What the card says while a step runs: the heading is the latest result (what the step before found), the line under
 * it is how that number came about and what's happening now. `at === STEPS.length` is the wrap-up after the last step.
 */
function stepCard(at: number, { p, search, level, healthName }: CardContext): { heading: ReactNode; detail: ReactNode } {
  const f = p?.funnel
  const L = level ? `L${level}` : 'your level'
  const langs = listOf(search.languages)
  const floor = p?.minHealth ?? 30
  switch (STEPS[at]?.key ?? 'done') {
    case 'queued':
      return { heading: 'Waiting for a free slot', detail: 'A few scans are running right now. Yours starts in a moment.' }
    case 'repos':
      return {
        heading: `Searching GitHub for ${langs} repos`,
        detail: `Active in the last ${p?.scan.pushedWithinDays ?? 90} days${search.minStars > 0 ? `, ${kStars(search.minStars)}+ stars` : ''}${search.topics.length ? `, tagged ${listOf(search.topics, 'or')}` : ''}, with open issues labelled good first issue or help wanted.`,
      }
    case 'issues':
      return p?.repos != null
        ? {
            heading: (
              <>
                Found <N>{fmt(p.repos)}</N> repos matching your search
              </>
            ),
            detail: (
              <>
                {reposStory(p.scan.reposOnGitHub, p.scan.reposSeen, p.repos)}
                Now collecting their open, unassigned issues…
              </>
            ),
          }
        : { heading: 'Collecting open, unassigned issues', detail: 'Reading the issue lists of every repo the search kept…' }
    case 'details':
      return f?.found != null
        ? {
            heading: (
              <>
                Found <N>{fmt(f.found)}</N> open, unassigned issues
              </>
            ),
            detail: `Across ${p?.repos != null ? fmt(p.repos) : 'the'} repos. Now scoring each repo's health out of 100: recent commits, reply speed, merged PRs and community files. Your minimum: ${healthName}${floor > 0 ? ` (${floor}+)` : ''}.`,
          }
        : { heading: 'Scoring repo health', detail: 'Recent commits, reply speed, merged PRs and community files, out of 100.' }
    case 'competition':
      if (f?.healthy != null && f.found != null)
        return floor > 0
          ? {
              heading: (
                <>
                  <N>{fmt(f.healthy)}</N> issues are in healthy repos
                </>
              ),
              detail: `${f.found - f.healthy > 0 ? `${fmt(f.found - f.healthy)} dropped from repos scoring under ${floor}. ` : 'None dropped for health. '}Now checking who is on the rest already: assignees, open PRs and “I’ll take this” comments…`,
            }
          : { heading: 'Every repo kept', detail: 'Your health minimum is Any. Now checking who is on these already: assignees, open PRs and “I’ll take this” comments…' }
      return { heading: 'Checking the competition', detail: 'Assignees, open PRs and “I’ll take this” comments…' }
    case 'classify':
      return f?.open != null && f.healthy != null
        ? {
            heading: (
              <>
                <N>{fmt(f.open)}</N> issues are still up for grabs
              </>
            ),
            detail: `${f.healthy - f.open > 0 ? `${fmt(f.healthy - f.open)} already had someone on them. ` : 'Nobody is on any of them yet. '}Now sorting by level and difficulty to find what fits ${L}…`,
          }
        : { heading: `Sorting for ${L}`, detail: 'By level and difficulty…' }
    default:
      return f?.atLevel != null && f.found != null
        ? {
            heading: (
              <>
                <N>{fmt(f.atLevel)}</N> mission{f.atLevel === 1 ? '' : 's'} fit {L}
              </>
            ),
            detail: `Out of ${fmt(f.found)} issues found, these passed every check. Laying out your list…`,
          }
        : { heading: 'Every check is done', detail: 'Laying out your list…' }
  }
}

/** A raw find, one at a time, cycling: a taste of what's turning up. Not usable on purpose (no links, no buttons, `inert`). */
function FindTicker({ samples }: { samples: FeedPreview['samples'] }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (samples.length < 2) return
    const id = setInterval(() => setI((n) => n + 1), 2600)
    return () => clearInterval(id)
  }, [samples.length])
  if (samples.length === 0) return null
  const s = samples[i % samples.length]
  return (
    <div className="mt-3 flex min-w-0 items-center gap-2 border-t border-dashed border-line pt-2.5 text-xs text-muted" data-testid="raw-finds">
      <span className="shrink-0 rounded border border-muted/40 px-1 font-mono text-[9px] font-bold uppercase tracking-wider">unchecked</span>
      <span key={s.id} inert aria-label="A raw find, not checked yet" className="pointer-events-none flex min-w-0 animate-fade-up items-center gap-1.5 select-none">
        {s.language && <TechLogo name={s.language} className="h-3 w-3 shrink-0" />}
        <span className="shrink-0 font-mono">{s.repo}</span>
        <span className="truncate text-fg/80">
          #{s.number} {s.title}
        </span>
      </span>
    </div>
  )
}

export type ScanPhase = 'running' | 'finishing' | 'done'

/**
 * A GitHub scan as a scouting report: the scan animation, the step track, and one card for the step that's running,
 * saying what the last step found and what's happening now (with a glimpse of raw finds once issues are in).
 * `finishing`: every step is done and the checked list is loading. `done`: the report folds into one line and the list
 * takes over below it, so nothing jumps.
 */
export default function SearchProgress({
  status,
  preview,
  level = null,
  search,
  healthName,
  phase = 'running',
}: {
  status: SearchStatus
  preview?: FeedPreview
  level?: number | null
  search: SearchFilters
  healthName: string
  phase?: ScanPhase
}) {
  const finished = phase !== 'running' || status.status === 'DONE'
  const at = finished ? STEPS.length : Math.max(0, STEPS.findIndex((s) => s.key === (status.step ?? 'queued')))
  const elapsed = useElapsed(finished)
  const folded = phase === 'done'
  const f = preview?.funnel
  const card = stepCard(at, { p: preview, search, level, healthName })
  const took = status.durationMs ? Math.max(1, Math.round(status.durationMs / 1000)) : null
  const fold = (open: boolean) => cx('grid transition-[grid-template-rows,opacity] duration-500 ease-out', open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')

  return (
    <section role="status" aria-label="Scanning GitHub" className="animate-fade-up">
      {/* Done: one line */}
      <div className={fold(folded)} inert={!folded}>
        <div className="min-h-0 overflow-hidden">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-success/30 bg-success-soft/40 px-4 py-2.5 text-sm" data-testid="scan-complete">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-success">
              <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
              Scan complete
            </span>
            <span className="text-muted">
              {f?.found != null && f.atLevel != null ? (
                <>
                  <strong className="font-semibold text-fg">{fmt(f.atLevel)}</strong> of {fmt(f.found)} finds passed every check
                </>
              ) : (
                'Everything below is checked'
              )}
            </span>
            <span className="ml-auto font-mono text-xs text-muted tabular-nums">{took ? `${took}s` : elapsed}</span>
          </p>
        </div>
      </div>

      {/* Running: the full report */}
      <div className={fold(!folded)} inert={folded}>
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
                <span aria-hidden className="relative flex h-2 w-2">
                  <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60" />
                  <span className="relative h-2 w-2 rounded-full bg-accent" />
                </span>
                // scanning github
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{phase === 'finishing' ? 'Laying out your list…' : 'Finding your missions…'}</h2>
              <p className="mt-1 text-sm text-muted">This may take up to a minute… Every find is checked before it reaches your list.</p>
            </div>
            <span className="rounded-md border border-line px-2 py-0.5 font-mono text-xs text-muted tabular-nums" aria-label={`Elapsed ${elapsed}`}>
              {elapsed}
            </span>
          </div>

          <div className="mt-5 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
            <ScanLoop busy={at >= 2} />
          </div>

          {/* The step track */}
          <ol className="mt-5 grid grid-cols-6 gap-1.5" aria-label="Stages">
            {STEPS.map((s, i) => {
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
                    {s.label}
                  </span>
                </li>
              )
            })}
          </ol>

          {/* The step card: what the last step found, and what's happening now */}
          <div className="relative mt-4 min-h-[8.5rem] overflow-hidden rounded-xl border border-line bg-surface px-5 py-4" data-testid="step-card">
            <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-accent" />
            <div key={at} className="animate-fade-up">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                {at < STEPS.length ? (
                  <>
                    Step {at + 1} of {STEPS.length} <span className="text-accent">| {STEPS[at].label}</span>
                  </>
                ) : (
                  <span className="text-accent">All checks done</span>
                )}
              </p>
              <p className="mt-1.5 text-lg font-bold tracking-tight" data-testid="step-heading">
                {card.heading}
              </p>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted" data-testid="step-detail">
                {card.detail}
              </p>
            </div>
            {at >= 3 && <FindTicker samples={preview?.samples ?? []} />}
          </div>
        </div>
      </div>
    </section>
  )
}
