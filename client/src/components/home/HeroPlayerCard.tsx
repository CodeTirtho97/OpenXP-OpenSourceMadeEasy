import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Compass, Flame, GitMerge, GitPullRequest, Sparkles, Star, Wrench, Zap } from 'lucide-react'
import { cx } from '../../utils/cx'
import { prefersMotion } from '../../utils/motion'

// Real thresholds from levels.json (L1–L4)
const LEVELS = [
  { level: 1, name: 'Rookie', min: 0 },
  { level: 2, name: 'Explorer', min: 100 },
  { level: 3, name: 'Fixer', min: 300 },
  { level: 4, name: 'Builder', min: 700 },
]
type Merge = { pr: number; repo: string; tier: 'Easy' | 'Medium' | 'Hard'; xp: number }
// The story the card plays: each merge adds that tier's XP at the player's level at the time
const MERGES: Merge[] = [
  { pr: 101, repo: 'acme/docs', tier: 'Medium', xp: 20 },
  { pr: 214, repo: 'acme/cli', tier: 'Hard', xp: 40 },
  { pr: 37, repo: 'tiny/ui', tier: 'Hard', xp: 40 }, // → L2 Explorer
  { pr: 488, repo: 'acme/cli', tier: 'Medium', xp: 40 },
  { pr: 92, repo: 'orbit/api', tier: 'Hard', xp: 70 },
  { pr: 615, repo: 'acme/docs', tier: 'Hard', xp: 70 },
  { pr: 140, repo: 'orbit/api', tier: 'Medium', xp: 40 }, // → L3 Fixer
]
const STEP_MS = 2300
const HOLD_MS = 4200

const levelFor = (xp: number) => [...LEVELS].reverse().find((l) => xp >= l.min)!
const BADGES = [
  { icon: GitMerge, label: 'First merge', earned: (m: number) => m >= 1 },
  { icon: Compass, label: 'Explorer', earned: (_: number, l: number) => l >= 2 },
  { icon: Flame, label: '5 merges', earned: (m: number) => m >= 5 },
  { icon: Wrench, label: 'Fixer', earned: (_: number, l: number) => l >= 3 },
]
// Issue labels and languages drifting around the card: [text, left %, top %, depth, colour]
const CHIPS: [string, number, number, number, string][] = [
  ['good first issue', -4, 10, 1.4, 'border-success/40 text-success'],
  ['TypeScript', 78, 4, 0.8, 'border-level/40 text-level'],
  ['help wanted', 84, 40, 1.8, 'border-accent/40 text-accent'],
  ['bug', -2, 56, 1, 'border-danger/40 text-danger'],
  ['Python', 80, 78, 1.3, 'border-xp/40 text-xp'],
  ['docs', 4, 88, 0.7, 'border-warn/40 text-warn'],
]
// A fixed 5×5 mirrored identicon for the player
const IDENTICON = ['10101', '01110', '11011', '01010', '10001']
// Burst particles on level-up
const BURST = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2
  return { dx: `${Math.cos(a) * 170}px`, dy: `${Math.sin(a) * 200}px` }
})

/** Hero art: a holographic "player card" that tilts toward the pointer and levels itself up on a loop. */
export default function HeroPlayerCard() {
  const animated = prefersMotion()
  const [step, setStep] = useState(animated ? 0 : MERGES.length)
  const wrap = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!animated) return
    const id = setTimeout(() => setStep((s) => (s >= MERGES.length ? 0 : s + 1)), step >= MERGES.length ? HOLD_MS : step === 0 ? 1200 : STEP_MS)
    return () => clearTimeout(id)
  }, [step, animated])

  const done = MERGES.slice(0, step)
  const xp = done.reduce((t, m) => t + m.xp, 0)
  const lvl = levelFor(xp)
  const prevLvl = levelFor(xp - (done.at(-1)?.xp ?? 0))
  const leveledUp = step > 0 && lvl.level > prevLvl.level
  const next = LEVELS.find((l) => l.level === lvl.level + 1)!
  const pct = Math.round(((xp - lvl.min) / (next.min - lvl.min)) * 100)
  const last = done.at(-1)

  // Pointer → tilt and parallax, written straight to CSS variables (no re-render)
  function onMove(e: PointerEvent<HTMLDivElement>) {
    if (!animated || !wrap.current) return
    const r = wrap.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    const s = wrap.current.style
    s.setProperty('--rx', `${-y * 18}deg`)
    s.setProperty('--ry', `${x * 22}deg`)
    s.setProperty('--px', `${x}`)
    s.setProperty('--py', `${y}`)
    s.setProperty('--mx', `${(x + 0.5) * 100}%`)
    s.setProperty('--my', `${(y + 0.5) * 100}%`)
    wrap.current.dataset.tilt = 'on'
  }
  function onLeave() {
    if (!wrap.current) return
    const s = wrap.current.style
    ;['--rx', '--ry', '--px', '--py'].forEach((v) => s.setProperty(v, '0'))
    wrap.current.dataset.tilt = 'off'
  }

  return (
    <div
      ref={wrap}
      aria-hidden
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      data-tilt="off"
      className="group/hero relative mx-auto flex h-[500px] w-full max-w-[520px] items-center justify-center select-none [perspective:1100px]"
      style={{ '--rx': '0deg', '--ry': '0deg', '--px': 0, '--py': 0, '--mx': '50%', '--my': '30%' } as CSSProperties}
    >
      {/* Backdrop glow + rotating rune ring */}
      <div className="absolute inset-[12%] rounded-full bg-level/15 blur-3xl" />
      <svg viewBox="0 0 100 100" className="absolute h-[92%] w-[92%] animate-[spin_80s_linear_infinite] opacity-70">
        <circle cx="50" cy="50" r="48" fill="none" strokeWidth="0.25" strokeDasharray="0.6 2.4" className="stroke-line-strong" />
        <circle cx="50" cy="50" r="42" fill="none" strokeWidth="0.2" className="stroke-line" />
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2
          return <circle key={i} cx={50 + Math.cos(a) * 42} cy={50 + Math.sin(a) * 42} r="0.9" className={i % 2 ? 'fill-accent' : 'fill-level'} />
        })}
      </svg>

      {/* Drifting chips with parallax depth */}
      {CHIPS.map(([text, l, t, depth, tone], i) => (
        <span
          key={text}
          className="absolute z-20 transition-transform duration-300 ease-out"
          style={{ left: `${l}%`, top: `${t}%`, transform: `translate(calc(var(--px) * ${depth * -38}px), calc(var(--py) * ${depth * -38}px))` }}
        >
          <span
            className={cx('block animate-float rounded-full border bg-surface/90 px-2.5 py-1 font-mono text-[11px] font-semibold shadow-lg backdrop-blur', tone)}
            style={{ animationDelay: `${i * 0.7}s`, animationDuration: `${4 + depth * 1.5}s` }}
          >
            {text}
          </span>
        </span>
      ))}

      {/* "PR merged" toast flying in for each step */}
      {last && step < MERGES.length + 1 && (
        <div key={step} className="absolute bottom-6 left-0 z-30 animate-toast">
          <div className="flex items-center gap-2 rounded-xl border border-success/40 bg-surface/95 px-3 py-2 shadow-xl backdrop-blur">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-success-soft text-success">
              <GitPullRequest className="h-4 w-4" />
            </span>
            <span className="leading-tight">
              <span className="block text-xs font-semibold">
                PR #{last.pr} merged · <span className="font-mono text-muted">{last.repo}</span>
              </span>
              <span className="font-mono text-[10px] text-muted">{last.tier} task</span>
            </span>
            <span className="ml-1 rounded-md bg-xp-soft px-1.5 py-0.5 font-mono text-xs font-bold text-xp">+{last.xp} XP</span>
          </div>
        </div>
      )}

      {/* The card: idle sway, pointer tilt on top */}
      <div className={cx('relative z-10', animated && 'group-data-[tilt=off]/hero:animate-sway')} style={{ transformStyle: 'preserve-3d' }}>
        <div
          key={leveledUp ? `up-${step}` : 'card'}
          className={cx(
            'relative w-[290px] overflow-hidden rounded-[22px] border border-line-strong bg-surface shadow-2xl shadow-black/30 transition-transform duration-200 ease-out',
            leveledUp && 'animate-flash',
          )}
          style={{ transform: 'rotateX(var(--rx)) rotateY(var(--ry))', transformStyle: 'preserve-3d' }}
        >
          {/* Rarity strip */}
          <div className="h-1.5 bg-linear-to-r from-level via-accent to-xp" />
          {/* Holographic sheen that follows the pointer */}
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
              <span className="flex items-center gap-1 text-xp">
                <Star className="h-3 w-3 fill-current" /> Open source
              </span>
            </div>

            <div className="mt-4 flex items-center gap-4">
              {/* Identicon avatar */}
              <div className="grid h-16 w-16 shrink-0 grid-cols-5 gap-[2px] rounded-xl border border-line bg-surface-2 p-2">
                {IDENTICON.join('')
                  .split('')
                  .map((c, i) => (
                    <span key={i} className={cx('rounded-[2px]', c === '1' ? 'bg-accent' : 'bg-transparent')} />
                  ))}
              </div>
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold">@you</p>
                <p key={lvl.level} className="animate-pop text-xl font-bold">
                  L{lvl.level} {lvl.name}
                </p>
              </div>
              {/* Level hexagon */}
              <div className="relative ml-auto grid h-14 w-12 shrink-0 place-items-center">
                {leveledUp && <span className="absolute inset-0 animate-pulse-ring rounded-full bg-level/50" />}
                <svg viewBox="0 0 40 44" className="absolute inset-0 h-full w-full text-level">
                  <path d="M20 2 37.3 12v20L20 42 2.7 32V12z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2.5" />
                </svg>
                <span key={lvl.level} className="relative animate-pop font-mono text-xl font-bold text-level">
                  {lvl.level}
                </span>
              </div>
            </div>

            {/* XP */}
            <div className="mt-5">
              <div className="flex items-end justify-between">
                <span className="flex items-center gap-1 font-mono text-2xl font-bold text-xp tabular-nums">
                  <Zap className="h-5 w-5 fill-current" />
                  {xp}
                </span>
                <span className="font-mono text-[10px] text-muted">
                  {next.min - xp} XP to L{next.level}
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line">
                <div className="relative h-full overflow-hidden rounded-full bg-xp transition-[width] duration-700 ease-out" style={{ width: `${Math.max(pct, 3)}%` }}>
                  <span className="absolute inset-y-0 left-0 w-1/3 animate-shimmer bg-linear-to-r from-transparent via-white/60 to-transparent" />
                </div>
              </div>
            </div>

            {/* Stats */}
            <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-xl border border-line text-center">
              {[
                ['Merged', done.length],
                ['Repos', new Set(done.map((m) => m.repo)).size],
                ['Streak', `${done.length}d`],
              ].map(([k, v]) => (
                <div key={k} className="py-2">
                  <p className="font-mono text-lg font-bold tabular-nums">{v}</p>
                  <p className="text-[10px] text-muted uppercase">{k}</p>
                </div>
              ))}
            </div>

            {/* Badges */}
            <div className="mt-4 flex items-center justify-between">
              {BADGES.map((b) => {
                const on = b.earned(done.length, lvl.level)
                return (
                  <span key={b.label} className="flex flex-col items-center gap-1" title={b.label}>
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

        {/* Level-up burst + banner */}
        {leveledUp && (
          <div key={`burst-${step}`} className="pointer-events-none absolute inset-0 z-30 grid place-items-center">
            {BURST.map((b, i) => (
              <svg key={i} viewBox="0 0 40 44" className={cx('absolute h-4 w-4 animate-burst', i % 3 === 0 ? 'text-xp' : i % 3 === 1 ? 'text-level' : 'text-accent')} style={{ '--dx': b.dx, '--dy': b.dy } as CSSProperties}>
                <path d="M20 2 37.3 12v20L20 42 2.7 32V12z" fill="currentColor" />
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
