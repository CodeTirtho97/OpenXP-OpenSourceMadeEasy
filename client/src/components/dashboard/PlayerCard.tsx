import { useState, type CSSProperties } from 'react'
import { Compass, Crown, Flame, GitMerge, ShieldCheck, Sparkles, Star, Wrench, Zap } from 'lucide-react'
import { useTilt } from '../../hooks/useTilt'
import type { Me } from '../../types/user'
import { cx } from '../../utils/cx'

export type PlayerStats = { merged: number | null; repos: number | null; weekStreak: number | null }

const BADGES = [
  { icon: GitMerge, label: 'First merge', earned: (m: number, _l: number) => m >= 1 },
  { icon: Compass, label: 'Explorer', earned: (_m: number, l: number) => l >= 2 },
  { icon: Flame, label: '5 merges', earned: (m: number, _l: number) => m >= 5 },
  { icon: Wrench, label: 'Fixer', earned: (_m: number, l: number) => l >= 3 },
]
const HEX = 'M20 2 37.3 12v20L20 42 2.7 32V12z'
const BURST = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2
  return { dx: `${Math.cos(a) * 170}px`, dy: `${Math.sin(a) * 200}px` }
})

/** A 5×5 mirrored identicon from the login, for when the GitHub avatar can't load. */
function identicon(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return Array.from({ length: 25 }, (_, i) => {
    const row = Math.floor(i / 5)
    const col = i % 5
    const c = col > 2 ? 4 - col : col // mirror the right half
    return (h >>> (row * 3 + c)) & 1
  })
}

function Avatar({ login, url }: { login: string; url: string }) {
  const [failed, setFailed] = useState(!url)
  if (failed)
    return (
      <div className="grid h-16 w-16 shrink-0 grid-cols-5 gap-[2px] rounded-xl border border-line bg-surface-2 p-2">
        {identicon(login).map((on, i) => (
          <span key={i} className={cx('rounded-[2px]', on ? 'bg-accent' : 'bg-transparent')} />
        ))}
      </div>
    )
  return <img src={url} alt="" onError={() => setFailed(true)} className="h-16 w-16 shrink-0 rounded-xl border border-line bg-surface-2 object-cover" />
}

const PLAN: Record<Me['plan'], { label: string; icon: typeof Star; tone: string }> = {
  free: { label: 'Free', icon: Star, tone: 'text-muted' },
  pro: { label: 'Pro', icon: Crown, tone: 'text-xp' },
  admin: { label: 'Admin', icon: ShieldCheck, tone: 'text-level' },
}

/**
 * The player's own card, built from live data: avatar, level, XP, merges, streak and badges.
 * Tilts toward the pointer and sways when idle (like the Home hero). `celebrate` (any changing key) plays the level-up burst.
 * Decorative: everything on it is also written out on the page.
 */
export default function PlayerCard({ me, stats, celebrate }: { me: Me; stats: PlayerStats; celebrate: number | null }) {
  const { animated, bind } = useTilt<HTMLDivElement>()
  const p = me.progress
  const plan = PLAN[me.plan]
  const merged = stats.merged ?? 0
  const maxed = p.nextLevel === null
  const pct = maxed ? 100 : p.percent

  return (
    <div {...bind} aria-hidden className="group/hero relative mx-auto flex w-full max-w-[460px] py-10 items-center justify-center select-none [perspective:1100px]">
      {/* Glow and a slow rune ring behind the card */}
      <div className="absolute inset-[14%] rounded-full bg-level/15 blur-3xl" />
      <svg viewBox="0 0 100 100" className="absolute h-[96%] w-[96%] animate-[spin_90s_linear_infinite] opacity-60">
        <circle cx="50" cy="50" r="48" fill="none" strokeWidth="0.25" strokeDasharray="0.6 2.4" className="stroke-line-strong" />
        <circle cx="50" cy="50" r="42" fill="none" strokeWidth="0.2" className="stroke-line" />
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2
          return <circle key={i} cx={50 + Math.cos(a) * 42} cy={50 + Math.sin(a) * 42} r="0.9" className={i % 2 ? 'fill-accent' : 'fill-level'} />
        })}
      </svg>

      <div className={cx('relative z-10', animated && 'group-data-[tilt=off]/hero:animate-sway')} style={{ transformStyle: 'preserve-3d' }}>
        <div
          key={celebrate ?? 'card'}
          className={cx(
            'relative w-[290px] overflow-hidden rounded-[22px] border border-line-strong bg-surface shadow-2xl shadow-black/30 transition-transform duration-200 ease-out',
            celebrate !== null && 'animate-flash',
          )}
          style={{ transform: 'rotateX(var(--rx)) rotateY(var(--ry))', transformStyle: 'preserve-3d' }}
        >
          <div className="h-1.5 bg-linear-to-r from-level via-accent to-xp" />
          {/* Holographic sheen following the pointer */}
          <div
            className="pointer-events-none absolute inset-0 z-20 opacity-60 mix-blend-overlay transition-opacity group-data-[tilt=off]/hero:opacity-30"
            style={{
              background:
                'radial-gradient(circle at var(--mx) var(--my), rgb(255 255 255 / 0.55), transparent 45%), linear-gradient(115deg, transparent 25%, color-mix(in oklab, var(--level) 45%, transparent) 45%, color-mix(in oklab, var(--accent) 45%, transparent) 55%, transparent 75%)',
            }}
          />

          <div className="p-5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
              <span>Player card</span>
              <span className={cx('flex items-center gap-1', plan.tone)}>
                <plan.icon className="h-3 w-3 fill-current" /> {plan.label}
              </span>
            </div>

            <div className="mt-4 flex items-center gap-4">
              <Avatar login={me.login} url={me.avatarUrl} />
              <div className="min-w-0">
                <p className="truncate font-mono text-sm font-semibold">@{me.login}</p>
                <p key={p.level} className="animate-pop text-lg leading-tight font-bold text-balance">
                  L{p.level} {p.name}
                </p>
              </div>
              <div className="relative ml-auto grid h-14 w-12 shrink-0 place-items-center">
                {celebrate !== null && <span key={celebrate} className="absolute inset-0 animate-pulse-ring rounded-full bg-level/50" />}
                <svg viewBox="0 0 40 44" className="absolute inset-0 h-full w-full text-level">
                  <path d={HEX} fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2.5" />
                </svg>
                <span key={p.level} className="relative animate-pop font-mono text-xl font-bold text-level">
                  {p.level}
                </span>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-end justify-between">
                <span className="flex items-center gap-1 font-mono text-2xl font-bold text-xp tabular-nums">
                  <Zap className="h-5 w-5 fill-current" />
                  {me.totalPoints.toLocaleString()}
                </span>
                <span className="font-mono text-[10px] text-muted">{maxed ? 'Max level' : `${p.pointsNeeded} XP to L${p.nextLevel}`}</span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line">
                <div className="relative h-full overflow-hidden rounded-full bg-xp transition-[width] duration-700 ease-out" style={{ width: `${Math.max(pct, 3)}%` }}>
                  <span className="absolute inset-y-0 left-0 w-1/3 animate-shimmer bg-linear-to-r from-transparent via-white/60 to-transparent" />
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-xl border border-line text-center">
              {[
                ['Merged', stats.merged],
                ['Repos', stats.repos],
                ['Streak', stats.weekStreak === null ? null : `${stats.weekStreak}w`],
              ].map(([k, v]) => (
                <div key={k} className="py-2">
                  <p key={String(v)} className="animate-pop font-mono text-lg font-bold tabular-nums">
                    {v ?? '–'}
                  </p>
                  <p className="text-[10px] text-muted uppercase">{k}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between">
              {BADGES.map((b) => {
                const on = b.earned(merged, p.level)
                return (
                  <span key={b.label} className="flex flex-col items-center gap-1">
                    <span
                      key={String(on)}
                      className={cx('grid h-10 w-10 place-items-center rounded-xl border transition-colors', on ? 'animate-pop border-accent/50 bg-accent-soft text-accent' : 'border-dashed border-line-strong text-line-strong')}
                    >
                      <b.icon className="h-4.5 w-4.5" />
                    </span>
                    <span className={cx('text-[9px] font-medium', on ? 'text-fg' : 'text-muted/60')}>{b.label}</span>
                  </span>
                )
              })}
            </div>
          </div>
        </div>

        {/* Level-up: hexagon confetti and a banner */}
        {celebrate !== null && (
          <div key={`burst-${celebrate}`} className="pointer-events-none absolute inset-0 z-30 grid place-items-center">
            {BURST.map((b, i) => (
              <svg key={i} viewBox="0 0 40 44" className={cx('absolute h-4 w-4 animate-burst', i % 3 === 0 ? 'text-xp' : i % 3 === 1 ? 'text-level' : 'text-accent')} style={{ '--dx': b.dx, '--dy': b.dy } as CSSProperties}>
                <path d={HEX} fill="currentColor" />
              </svg>
            ))}
            <span className="absolute -top-5 flex animate-pop items-center gap-1.5 rounded-full border border-level bg-surface px-3 py-1 font-mono text-xs font-bold tracking-[0.2em] text-level uppercase shadow-xl">
              <Sparkles className="h-3.5 w-3.5" /> Level up!
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
