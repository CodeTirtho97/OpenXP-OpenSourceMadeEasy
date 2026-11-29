import type { ReactNode } from 'react'
import { ArrowUp } from 'lucide-react'
import type { FeedPreview } from '../../types/feed'
import { cx } from '../../utils/cx'
import Tooltip from '../ui/Tooltip'

type Funnel = FeedPreview['funnel']
type Reason = 'filters' | 'found' | 'open' | 'atLevel' | 'healthy' | 'unknown'

/** Which check left nothing: your view filters, or the first step of the scan that came up empty. */
function emptyReason(funnel: Funnel | null, activeCount: number): Reason {
  if (!funnel) return activeCount > 0 ? 'filters' : 'unknown'
  if (activeCount > 0 && (funnel.healthy ?? 0) > 0) return 'filters'
  // The scan's steps, then the health filter on top
  for (const k of ['found', 'open', 'atLevel', 'healthy'] as const) if (funnel[k] === 0) return k
  return activeCount > 0 ? 'filters' : 'unknown'
}

// The same repo tiles as the scan picture while it runs, held still: every tile scanned, none lit up
const COLS = 6
const ROWS = 4
const TILE = { w: 44, h: 30, dx: 54, dy: 40, x0: 8, y0: 8 }
const GRID_W = TILE.x0 * 2 + (COLS - 1) * TILE.dx + TILE.w
const GRID_H = TILE.y0 * 2 + (ROWS - 1) * TILE.dy + TILE.h
// The outer ring fades: there's more of GitHub beyond the edges
const edge = (c: number, r: number) => (c === 0 || c === COLS - 1 || r === 0 || r === ROWS - 1 ? 0.35 : 0.8)

/** The scan grid after the sweep, with nothing lit: every repo looked at, no match. Static. */
function EmptyGrid() {
  const cx0 = GRID_W / 2
  const cy0 = GRID_H / 2
  return (
    <svg aria-hidden viewBox={`0 0 ${GRID_W} ${GRID_H}`} className="h-auto w-48 shrink-0 sm:w-56">
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const c = i % COLS
        const r = Math.floor(i / COLS)
        return (
          <g key={i} transform={`translate(${TILE.x0 + c * TILE.dx} ${TILE.y0 + r * TILE.dy})`} opacity={edge(c, r)}>
            <rect width={TILE.w} height={TILE.h} rx="7" className="fill-surface stroke-line" strokeWidth="1.5" />
            <rect x="7" y="9" width={14 + ((i * 7) % 12)} height="3.5" rx="1.75" className="fill-line-strong" />
            <rect x="7" y="17" width={9 + ((i * 5) % 10)} height="3" rx="1.5" className="fill-line" />
          </g>
        )
      })}
      {/* The verdict, pinned over the middle */}
      <g transform={`translate(${cx0 - 52} ${cy0 - 15})`}>
        <rect width="104" height="30" rx="15" className="fill-bg stroke-warn" strokeWidth="1.5" />
        <text x="52" y="19.5" textAnchor="middle" className="fill-warn font-mono" fontSize="12" fontWeight="700" letterSpacing="0.5">
          0 MATCHES
        </text>
      </g>
    </svg>
  )
}

const n = (v: number | null) => (v === null ? '?' : v.toLocaleString())

type Tip = { where: string; what: ReactNode }

/**
 * The results came back empty: the scan grid with nothing lit, why it's empty (your filters, or the check that left
 * nothing, from the scan's funnel), the trail of counts, and what to change, pointing at the numbered rows of the search
 * panel above. Advice only, no buttons: the player changes the search there and scans again.
 */
export default function NoMissions({
  funnel,
  level,
  minHealth,
  activeCount,
  hasTopics,
  minStars,
}: {
  funnel: Funnel | null
  level: number
  minHealth: number
  activeCount: number
  hasTopics: boolean
  minStars: number
}) {
  const reason = emptyReason(funnel, activeCount)
  const f = funnel
  const anotherLanguage: Tip = { where: '01 Languages', what: 'add another language' }
  const otherSize: Tip = { where: '02 Repo size', what: minStars > 10 ? 'pick a smaller size to reach more repos' : 'try a different size' }
  const lessTopics: Tip = { where: '03 Topics', what: 'remove a topic, or leave it empty' }
  const scan = 'Then press Find missions to scan again.'

  const say: Record<Reason, { heading: string; detail: ReactNode; tips: Tip[]; after?: string }> = {
    filters: {
      heading: 'Your filters hide every mission',
      detail: f?.healthy ? `${n(f.healthy)} missions fit L${level}, but none match the filters you set.` : 'Nothing here matches the filters you set.',
      tips: [{ where: 'Filters', what: 'remove a chip above the list, or loosen All filters' }],
      after: 'The list updates right away, no new scan needed.',
    },
    found: {
      heading: 'No open issues turned up',
      detail: 'GitHub had no open, unassigned beginner-friendly issues for this search.',
      tips: [anotherLanguage, otherSize, ...(hasTopics ? [lessTopics] : [])],
      after: scan,
    },
    healthy: {
      heading: 'Every match is in a struggling repo',
      detail: `${n(f?.atLevel ?? null)} free issues fit L${level}, but all in repos with health under ${minHealth}, your filter.`,
      tips: [{ where: 'Repo health', what: 'lower it, or pick Any, in the filters above the list' }],
      after: 'It filters what was already found, so no new scan is needed.',
    },
    open: {
      heading: 'Someone beat you to all of them',
      detail: `${n(f?.found ?? null)} issues turned up, but each one is already assigned or has a PR.`,
      tips: [anotherLanguage, otherSize],
      after: scan,
    },
    atLevel: {
      heading: `Nothing at L${level} in this sector`,
      detail: `${n(f?.open ?? null)} free issues turned up, but they're above or below your level.`,
      tips: [anotherLanguage, otherSize],
      after: scan,
    },
    unknown: {
      heading: 'No missions in this sector yet',
      detail: 'Nothing at your level turned up in this search.',
      tips: [anotherLanguage, otherSize],
      after: scan,
    },
  }
  const s = say[reason]
  const trail: { key: keyof Funnel; label: string }[] = [
    { key: 'found', label: 'found' },
    { key: 'open', label: 'free' },
    { key: 'atLevel', label: `at L${level}` },
    { key: 'healthy', label: 'healthy enough' },
  ]
  // One line per block, for its tooltip: how that count is worked out
  const why: Record<keyof Funnel, string> = {
    found: 'Open issues with no one assigned, from the repos the scan kept.',
    open: 'What’s left after dropping issues someone is assigned to or has a PR for.',
    atLevel: `What’s left after sorting by difficulty: the issues that fit L${level}.`,
    healthy: 'What’s left after your Repo health filter, the one above the list.',
  }


  return (
    <div className="flex animate-fade-up flex-col items-center gap-6 rounded-2xl border border-dashed border-line-strong bg-surface/50 px-6 py-8 sm:flex-row sm:items-center sm:gap-8 sm:px-8" data-testid="no-missions">
      <EmptyGrid />
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// sector clear</p>
        <h3 className="mt-1.5 text-xl font-bold tracking-tight">{s.heading}</h3>
        <p className="mt-1 text-sm text-muted">{s.detail}</p>

        {f && f.found !== null && (
          // The count after each check, as blocks that step down; the one that hit zero is outlined in amber
          <ol className="mt-4 grid max-w-md grid-cols-4 gap-2" aria-label="How the scan narrowed down" data-testid="empty-trail">
            {trail.map((t) => {
              const v = f[t.key]
              const share = v === null || !f.found ? 0 : v / f.found
              const hit = t.key === reason
              return (
                <li key={t.key} data-testid={`trail-${t.key}`}>
                  <Tooltip content={why[t.key]} side="top" className="flex w-full">
                    <span tabIndex={0} className="group/block block w-full cursor-help rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                      <span
                        aria-hidden
                        className={cx(
                          'flex h-12 items-end overflow-hidden rounded-md border transition-colors',
                          hit ? 'border-dashed border-warn bg-warn-soft/40' : 'border-line bg-surface-2/60 group-hover/block:border-line-strong',
                        )}
                      >
                        {v !== null && v > 0 && <span className="block w-full rounded-sm bg-accent/70" style={{ height: `${Math.max(8, share * 100)}%` }} />}
                      </span>
                      <span className="mt-1.5 block">
                        <span className={cx('block font-mono text-sm font-bold tabular-nums', hit ? 'text-warn' : v === null ? 'text-muted' : 'text-fg')}>{n(v)}</span>{' '}
                        <span className="block text-[11px] text-muted underline decoration-line-strong decoration-dotted underline-offset-2">{t.label}</span>
                      </span>
                    </span>
                  </Tooltip>
                </li>
              )
            })}
          </ol>
        )}

        <div className="mt-5 border-t border-dashed border-line pt-4" data-testid="empty-tips">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">What to change</p>
          <ul className="mt-2 space-y-1.5">
            {s.tips.map((t) => (
              <li key={t.where} className="flex items-baseline gap-2 text-sm">
                <ArrowUp aria-hidden className="h-3.5 w-3.5 shrink-0 translate-y-0.5 text-accent" />
                <span>
                  <span className="font-mono text-xs font-semibold text-accent">{t.where}</span>
                  <span className="text-muted">: </span>
                  {t.what}
                </span>
              </li>
            ))}
          </ul>
          {s.after && <p className="mt-2 text-xs text-muted">{s.after}</p>}
        </div>
      </div>
    </div>
  )
}
