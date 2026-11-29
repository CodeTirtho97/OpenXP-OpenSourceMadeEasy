import { useEffect, useState, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowRight, Crown, Infinity as InfinityIcon, Lock } from 'lucide-react'
import { fetchClaims } from '../../api/claims'
import { retryUnlessClientError } from '../../api/client'
import { fetchPresets } from '../../api/feed'
import { fetchPlans } from '../../api/scoring'
import { usePlan } from '../../hooks/useMe'
import type { Me, PlanLimits } from '../../types/user'
import { cx } from '../../utils/cx'
import { prefersMotion } from '../../utils/motion'
import PlanBadge from '../plans/PlanBadge'
import HudPanel from '../ui/HudPanel'
import LevelBadge from '../ui/LevelBadge'
import ProgressBar from '../ui/ProgressBar'

const at = (i: number) => ({ '--i': i }) as CSSProperties
type Tone = 'accent' | 'warn' | 'danger' | 'xp'
type Gauge = {
  label: string
  /** 0–1 of the pips lit; null = locked (not on this plan) */
  fill: number | null
  value: string
  sub: string
  tone: Tone
  /** Segments to draw (one per unit, at most 10); none = unlimited, drawn as one full bar */
  pips?: number
  pro?: number | null
}
const TEXT: Record<Tone, string> = { accent: 'text-accent', warn: 'text-warn', danger: 'text-danger', xp: 'text-xp' }
const FILL: Record<Tone, string> = { accent: 'bg-accent', warn: 'bg-warn', danger: 'bg-danger', xp: 'bg-xp' }
const pipsFor = (limit: number | null) => (limit === null ? undefined : Math.min(limit, 10))

/** One limit as a HUD counter: a big number, its label, and a row of pips (lit = available). Free players see Pro's value. */
function Counter({ g, i }: { g: Gauge; i: number }) {
  // Pips light up one by one shortly after mount (at once for reduced motion and in tests)
  const [animated] = useState(prefersMotion)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!animated) return
    const t = setTimeout(() => setOn(true), 200 + i * 150)
    return () => clearTimeout(t)
  }, [animated, i])
  const lit = !animated || on
  const locked = g.fill === null
  const litCount = g.pips ? Math.round((g.fill ?? 0) * g.pips) : 0

  return (
    <li aria-label={`${g.label}: ${g.value === '∞' ? 'unlimited' : g.value} ${g.sub}`}>
      <div aria-hidden className="flex items-center gap-2.5">
        <span className={cx('font-mono text-3xl leading-none font-bold tabular-nums', locked ? 'text-muted' : TEXT[g.tone])}>
          {locked ? <Lock className="h-6 w-6" /> : g.value === '∞' ? <InfinityIcon className="h-8 w-8" strokeWidth={2.5} /> : g.value}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block text-sm font-semibold">{g.label}</span>
          <span className="block truncate font-mono text-[10px] text-muted">{g.sub}</span>
        </span>
      </div>
      <div aria-hidden className="mt-2.5 flex h-2 gap-[3px]">
        {locked ? (
          Array.from({ length: 10 }, (_, k) => <span key={k} className="flex-1 rounded-[2px] border border-dashed border-line-strong" />)
        ) : g.pips ? (
          Array.from({ length: g.pips }, (_, k) => (
            <span
              key={k}
              className={cx('flex-1 rounded-[2px] transition-colors duration-300', lit && k < litCount ? FILL[g.tone] : 'bg-line')}
              style={{ transitionDelay: animated ? `${k * 45}ms` : undefined }}
            />
          ))
        ) : (
          <span className={cx('relative flex-1 overflow-hidden rounded-[2px] transition-opacity duration-500', FILL[g.tone], lit ? 'opacity-100' : 'opacity-0')}>
            <span className="absolute inset-y-0 left-0 w-1/3 animate-shimmer bg-linear-to-r from-transparent via-white/60 to-transparent" />
          </span>
        )}
      </div>
      {g.pro !== undefined && (
        <p aria-hidden className="mt-1.5 font-mono text-[10px] text-xp/80">
          Pro: {g.pro === null ? 'unlimited' : g.pro}
        </p>
      )}
    </li>
  )
}

/** Today's limits on this plan, as four counters. Free players see what Pro would give. */
function Limits() {
  const { data: plan } = usePlan()
  const claims = useQuery({ queryKey: ['claims'], queryFn: fetchClaims, staleTime: 30_000, retry: retryUnlessClientError })
  const presets = useQuery({ queryKey: ['presets'], queryFn: fetchPresets, retry: retryUnlessClientError })
  const plans = useQuery({ queryKey: ['plans-config'], queryFn: fetchPlans, staleTime: Infinity, retry: retryUnlessClientError })
  if (!plan) return null
  const free = plan.plan === 'free'
  const pro: Partial<PlanLimits> = free ? (plans.data?.pro ?? {}) : {}
  const l = plan.limits
  const proHint = (v: number | null | undefined, mine: number | null) => (free && v !== undefined && v !== mine ? v : undefined)

  const searchesLeft = l.freshFetchesPerDay === null ? null : Math.max(0, l.freshFetchesPerDay - plan.usage.freshFetches)
  const claimLimit = claims.data?.limit ?? l.maxActiveClaims
  const claimsFree = claimLimit === null || !claims.data ? null : Math.max(0, claimLimit - claims.data.active)
  const level = (left: number | null, limit: number | null): Tone =>
    left === null || limit === null ? 'accent' : left === 0 ? 'danger' : left <= Math.max(1, Math.floor(limit / 5)) ? 'warn' : 'accent'

  const gauges: Gauge[] = [
    {
      label: 'Scans',
      fill: searchesLeft === null ? 1 : searchesLeft / l.freshFetchesPerDay!,
      value: searchesLeft === null ? '∞' : String(searchesLeft),
      sub: searchesLeft === null ? 'unlimited' : `of ${l.freshFetchesPerDay} left today`,
      tone: level(searchesLeft, l.freshFetchesPerDay),
      pips: pipsFor(l.freshFetchesPerDay),
      pro: proHint(pro.freshFetchesPerDay, l.freshFetchesPerDay),
    },
    {
      label: 'Languages',
      fill: 1,
      value: l.maxLanguagesPerSearch === null ? '∞' : String(l.maxLanguagesPerSearch),
      sub: 'per scan',
      tone: 'accent',
      pips: pipsFor(l.maxLanguagesPerSearch),
      pro: proHint(pro.maxLanguagesPerSearch, l.maxLanguagesPerSearch),
    },
    {
      label: 'Claims',
      fill: claimLimit === null ? 1 : claimsFree === null ? 0 : claimsFree / claimLimit,
      value: claimLimit === null ? '∞' : claimsFree === null ? String(claimLimit) : String(claimsFree),
      sub: claimLimit === null ? 'unlimited' : `of ${claimLimit} slots free`,
      tone: level(claimsFree, claimLimit),
      pips: pipsFor(claimLimit),
      pro: proHint(pro.maxActiveClaims, l.maxActiveClaims),
    },
    {
      label: 'Presets',
      fill: l.maxSavedPresets === 0 ? null : l.maxSavedPresets === null ? 1 : Math.max(0, l.maxSavedPresets - (presets.data?.presets.length ?? 0)) / l.maxSavedPresets,
      value: l.maxSavedPresets === null ? '∞' : String(Math.max(0, l.maxSavedPresets - (presets.data?.presets.length ?? 0))),
      sub: l.maxSavedPresets === 0 ? 'Pro only' : l.maxSavedPresets === null ? 'unlimited' : `of ${l.maxSavedPresets} left`,
      tone: 'xp',
      pips: l.maxSavedPresets ? pipsFor(l.maxSavedPresets) : undefined,
      pro: proHint(pro.maxSavedPresets, l.maxSavedPresets),
    },
  ]

  return (
    <HudPanel label="Your plan limits" style={at(1)} className="px-6 pt-5 pb-6">
      <div className="flex items-center justify-between gap-3 border-b border-dashed border-line-strong pb-3 pl-3">
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
          <span aria-hidden className="relative flex h-1.5 w-1.5">
            <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-accent" />
          </span>
          today on your plan
        </p>
        <PlanBadge plan={plan.plan} />
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-x-8 gap-y-6">
        {gauges.map((g, i) => (
          <Counter key={g.label} g={g} i={i} />
        ))}
      </ul>
      <p className="mt-6 border-t border-dashed border-line-strong pt-3 pr-3 text-xs text-muted">
        Scans anyone ran in the last few hours are shared and free.
        {free && (
          <>
            {' '}
            <Link to="/plans" className="group inline-flex items-center gap-1 font-semibold text-xp">
              <Crown aria-hidden className="h-3 w-3" /> Compare plans
              <ArrowRight aria-hidden className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </>
        )}
      </p>
    </HudPanel>
  )
}

/** The Explore header: the promise, the player's level and what it means for the feed, and today's plan limits. */
export default function ExploreHero({ me }: { me: Me }) {
  const p = me.progress
  return (
    <header className="stagger grid items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
      <div style={at(0)}>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// explore | live github issues</p>
        <h1 className="mt-3 text-4xl leading-tight font-bold tracking-tight sm:text-5xl">
          Find your next <span className="text-accent">merge</span>.
        </h1>
        <p className="mt-4 max-w-xl text-muted">Open, unassigned issues sorted by your level. Every card shows the XP it pays, how busy it is, and how quickly the maintainers reply.</p>

        {/* Your level, straight on the hero: badge, rail, what's next */}
        <div className="mt-8 flex max-w-xl items-center gap-4">
          <LevelBadge level={me.level} size="md" glow />
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">
                L{me.level} <span className="text-level">{p.name}</span>
              </span>
              <span className="font-mono text-xs text-muted">{p.nextLevel ? `${p.pointsNeeded.toLocaleString()} XP to L${p.nextLevel}` : 'top level'}</span>
            </p>
            <div className="mt-2">
              <ProgressBar value={p.percent} label={`Progress to level ${p.nextLevel ?? me.level}`} tone="xp" size="sm" shimmer />
            </div>
          </div>
        </div>
        <p className="mt-4 max-w-xl text-xs text-muted">
          You'll see <span className="font-semibold text-accent">L{me.level} issues at full XP</span>
          {p.nextLevel && (
            <>
              {' '}
              and <span className="font-semibold text-level">L{p.nextLevel} easy ones</span> {me.level === 1 ? 'you can take on too' : 'as a locked preview'}
            </>
          )}
          {me.level > 1 && '. Easier levels pay ½ XP and are off by default'}.
        </p>
      </div>
      <Limits />
    </header>
  )
}
