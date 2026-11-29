import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Compass, GitMerge, Loader2, Sparkles, SquareKanban, TrendingUp, Zap } from 'lucide-react'
import { claimCelebration, markCelebrated, type Visit } from '../../hooks/useVisit'
import type { Me } from '../../types/user'
import { ago, plural } from '../../utils/format'
import { buttonClass } from '../ui/buttonClass'
import CountUp from '../ui/CountUp'
import ProgressBar from '../ui/ProgressBar'
import PlayerCard, { type PlayerStats } from './PlayerCard'

const at = (i: number) => ({ '--i': i }) as CSSProperties

/** What changed since the last visit (returning players), or a first-day / new-device welcome. */
function SinceLastVisit({ me, visit, merged }: { me: Me; visit: Visit; merged: number | null }) {
  if (visit.kind === 'first')
    return <p className="mt-4 max-w-xl text-sm text-muted">Your account is ready. Finish the three tutorial steps below, then pick one of your Top 3 matches.</p>
  const b = visit.baseline
  if (visit.kind === 'new-device' || !b) return <p className="mt-4 max-w-xl text-sm text-muted">Good to see you again. Here's where you stand and what to do next.</p>

  const xp = me.totalPoints - b.xp
  const levels = me.level - b.level
  const merges = merged !== null && b.merged !== null ? merged - b.merged : 0
  const changed = xp > 0 || levels > 0 || merges > 0
  return (
    <div className="mt-4" data-testid="since-last-visit">
      <p className="text-sm text-muted">{changed ? `Since your last visit (${ago(b.at)}):` : `Nothing new since your last visit (${ago(b.at)}). Your matches below are fresh.`}</p>
      {changed && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {xp > 0 && (
            <li className="inline-flex animate-pop items-center gap-1 rounded-full border border-xp/40 bg-xp-soft px-3 py-1 font-mono text-sm font-bold text-xp" style={{ animationDelay: '300ms' }}>
              <Zap aria-hidden className="h-3.5 w-3.5 fill-current" />+{xp.toLocaleString()} XP
            </li>
          )}
          {merges > 0 && (
            <li className="inline-flex animate-pop items-center gap-1.5 rounded-full border border-success/40 bg-success-soft px-3 py-1 text-sm font-semibold text-success" style={{ animationDelay: '420ms' }}>
              <GitMerge aria-hidden className="h-3.5 w-3.5" />
              {plural(merges, 'new merge')}
            </li>
          )}
          {levels > 0 && (
            <li className="inline-flex animate-pop items-center gap-1.5 rounded-full border border-level/40 bg-level-soft px-3 py-1 text-sm font-semibold text-level" style={{ animationDelay: '540ms' }}>
              <TrendingUp aria-hidden className="h-3.5 w-3.5" />
              Reached L{me.level} {me.progress.name}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

/**
 * The Dashboard's opening: a greeting that knows if you're new or back, your level and XP, and your own player card.
 * XP that arrives while the page is open rises off the counter; a new level plays the card's burst (once per level).
 */
export default function DashboardHero({ me, visit, stats, syncing }: { me: Me; visit: Visit; stats: PlayerStats; syncing: boolean }) {
  const p = me.progress

  // Level-up celebration: once per new level, whether it happened while away or while watching
  const [celebrate, setCelebrate] = useState<number | null>(null)
  const firstLevel = useRef(true)
  useEffect(() => {
    const fromAway = visit.kind === 'returning' && visit.baseline !== null && me.level > visit.baseline.level
    if (firstLevel.current && !fromAway) markCelebrated(me.id, me.level)
    // Intentional: the "already celebrated?" record lives in localStorage (outside React), so it can only be read and claimed in an effect
    // oxlint-disable-next-line react/set-state-in-effect
    else if (claimCelebration(me.id, me.level)) setCelebrate(Date.now())
    firstLevel.current = false
  }, [me.id, me.level, visit])

  // XP arriving live: "+N XP" floats up from the counter
  const [gain, setGain] = useState<{ n: number; key: number } | null>(null)
  const lastXp = useRef(me.totalPoints)
  useEffect(() => {
    const diff = me.totalPoints - lastXp.current
    lastXp.current = me.totalPoints
    if (diff > 0) setGain({ n: diff, key: Date.now() })
  }, [me.totalPoints])

  const greeting = visit.kind === 'first' ? 'Welcome to OpenXP,' : 'Welcome back,'

  return (
    <section aria-labelledby="hello-title" className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
      <div className="stagger min-w-0">
        <div className="flex flex-wrap items-center gap-3" style={at(0)}>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// player one | {visit.kind === 'first' ? 'new game' : visit.kind === 'returning' ? 'save loaded' : 'progress synced'}</p>
          {syncing && (
            <span role="status" className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
              <Loader2 aria-hidden className="h-3 w-3 animate-spin" />
              Syncing your pull requests…
            </span>
          )}
        </div>
        <h1 id="hello-title" className="mt-3 text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl" style={at(1)}>
          {greeting} <span className="block truncate text-accent">{me.login}.</span>
        </h1>
        <div style={at(2)}>
          <SinceLastVisit me={me} visit={visit} merged={stats.merged} />
        </div>

        {/* Level and XP */}
        <div className="mt-8 border-t border-line pt-6" style={at(3)}>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Your level</p>
              <h2 key={p.level} className="mt-0.5 animate-pop text-2xl font-bold text-level">
                L{p.level} {p.name}
              </h2>
            </div>
            <p className="relative flex items-baseline gap-1.5 text-muted">
              <Zap aria-hidden className="h-5 w-5 self-center fill-xp text-xp" />
              <span className="font-mono text-4xl font-bold text-xp tabular-nums" data-testid="total-xp">
                <CountUp value={me.totalPoints} />
              </span>
              <span className="font-mono text-sm">XP</span>
              {gain && (
                <span key={gain.key} aria-hidden className="absolute -top-2 left-1/2 animate-rise-in rounded-full border border-xp/60 bg-surface px-2.5 py-0.5 font-mono text-sm font-bold whitespace-nowrap text-xp shadow-[0_0_20px_-6px_var(--xp)]">
                  +{gain.n} XP
                </span>
              )}
            </p>
          </div>
          <div className="mt-4">
            <ProgressBar value={p.nextLevel ? p.percent : 100} label="Progress to the next level" tone="level" size="lg" shimmer />
            <div className="mt-2 flex items-center justify-between gap-2 text-sm">
              <p className="text-muted">{p.nextLevel ? `${p.pointsNeeded} XP to L${p.nextLevel} ${p.nextName}` : 'Top level reached. Legend!'}</p>
              <span className="font-mono text-xs text-level">{p.nextLevel ? p.percent : 100}%</span>
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap gap-3" style={at(4)}>
          <Link to="/explore" className={buttonClass('primary', 'lg', 'group')}>
            <Compass aria-hidden className="h-4 w-4" />
            Find your next issue
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <Link to="/tracker" className={buttonClass('secondary', 'lg')}>
            <SquareKanban aria-hidden className="h-4 w-4" />
            Open Tracker
          </Link>
        </div>
        {celebrate !== null && (
          <p role="status" className="mt-4 inline-flex animate-fade-up items-center gap-1.5 text-sm font-semibold text-level">
            <Sparkles aria-hidden className="h-4 w-4" /> Level up! You reached L{p.level} {p.name}.
          </p>
        )}
      </div>

      <div className="animate-fade-up" style={{ animationDelay: '200ms' }}>
        <PlayerCard me={me} stats={stats} celebrate={celebrate} />
      </div>
    </section>
  )
}
