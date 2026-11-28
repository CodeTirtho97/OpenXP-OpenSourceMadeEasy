import { useEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react'
import { GitMerge, GitPullRequest, Search, Sparkles, Trophy, Zap, type LucideProps } from 'lucide-react'
import { cx } from '../../utils/cx'
import { prefersMotion } from '../../utils/motion'

type Stop = { icon: ComponentType<LucideProps>; label: string; tag: string; pays: boolean; angle: number }
// Four stops round the ring, clockwise from the top
const STOPS: Stop[] = [
  { icon: Search, label: 'Pick an issue', tag: '0 XP', pays: false, angle: -90 },
  { icon: GitPullRequest, label: 'Open a PR', tag: '0 XP', pays: false, angle: 0 },
  { icon: GitMerge, label: 'Merged', tag: '+XP', pays: true, angle: 90 },
  { icon: Trophy, label: 'Level up', tag: 'unlocks more', pays: false, angle: 180 },
]
const MERGED = 2
const LEVEL_UP = 3
// What each lap's merge pays (Level 1 task values), and the XP needed for Level 2
const LAPS = [20, 40, 40]
const GOAL = 100
const TOTAL = LAPS.length * STOPS.length // stops in the story (the last one is "Level up")
const CLOSE = TOTAL + 1 // travelling back to "Pick an issue" to close the circle, then it starts over
// Timing: the arc travels to a stop, then the stop "arrives" (lights up, pays), pauses, and moves on
const TRAVEL_MS = 1000
const DWELL_MS = 900
const MERGE_DWELL_MS = 1800
const START_MS = 800
const END_MS = 3600
const BANK_MS = 900 // the XP lands in the centre when the first orb arrives
// Where each stop's label goes, by angle: always on the outside of the ring
const LABEL_AT: Record<number, string> = {
  [-90]: 'bottom-full left-1/2 mb-2.5 -translate-x-1/2 items-center text-center',
  0: 'left-full top-1/2 ml-3 -translate-y-1/2 items-start',
  90: 'top-full left-1/2 mt-2.5 -translate-x-1/2 items-center text-center',
  180: 'right-full top-1/2 mr-3 -translate-y-1/2 items-end text-right',
}
// Where each stop's "what you earned" badge floats up, by angle: a spot its label doesn't use
const EARN_AT: Record<number, string> = {
  [-90]: 'left-full top-0 ml-10',
  0: 'bottom-full left-1/2 mb-3',
  90: 'bottom-full left-full',
  180: 'bottom-full left-1/2 mb-3',
}
// Hexagon confetti for the level-up
const BURST = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2
  return { dx: `${Math.cos(a) * 120}px`, dy: `${Math.sin(a) * 120}px` }
})
// XP orbs flying from "Merged" into the centre: sideways spread and start delay
const ORBS = [-10, 8, -4, 12, -12, 4].map((x, i) => ({ x: `${x}px`, delay: `${150 + i * 90}ms` }))

/**
 * The game loop as a ring: Pick → PR → Merged → Level up, then round to Pick again. Each step has two phases:
 * the arc travels to the stop, then the stop arrives and lights up. Only "Merged" pays: XP orbs fly from it into
 * the centre, and the total goes up as they land. Three laps reach Level 2, then the story starts over.
 */
export default function LoopRing() {
  const animated = prefersMotion()
  const [tick, setTick] = useState(animated ? 0 : TOTAL) // stops reached (or being travelled to); 0 = not started
  const [arrived, setArrived] = useState(true) // false while the arc is still travelling to `tick`
  const [inView, setInView] = useState(false)
  const [held, setHeld] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const stop = tick === 0 ? -1 : (tick - 1) % STOPS.length // the stop being travelled to / reached

  useEffect(() => {
    if (!animated || !inView || held) return
    if (!arrived) {
      const id = setTimeout(() => setArrived(true), TRAVEL_MS)
      return () => clearTimeout(id)
    }
    // Back at "Pick an issue" after the last lap: the story starts over from step 1
    if (tick === CLOSE) {
      const id = setTimeout(() => setTick(1), 0)
      return () => clearTimeout(id)
    }
    const dwell = tick === 0 ? START_MS : tick === TOTAL ? END_MS : stop === MERGED ? MERGE_DWELL_MS : DWELL_MS
    const id = setTimeout(() => {
      setTick(tick + 1)
      setArrived(false)
    }, dwell)
    return () => clearTimeout(id)
  }, [animated, inView, held, arrived, tick, stop])

  // A merge counts only once the arc has actually reached "Merged" (stops 3, 7, 11)
  const merges = LAPS.filter((_, lap) => {
    const m = lap * STOPS.length + MERGED + 1
    return m < tick || (m === tick && arrived)
  }).length
  const xp = tick === CLOSE && arrived ? 0 : LAPS.slice(0, merges).reduce((a, b) => a + b, 0)
  const atStop = (i: number) => arrived && i === stop
  const justMerged = atStop(MERGED) && tick !== CLOSE
  const leveledUp = xp >= GOAL && (atStop(LEVEL_UP) || tick === CLOSE)

  // The centre shows XP once it has landed (a beat after the merge), and drops straight back on a restart
  const [banked, setBanked] = useState(xp)
  useEffect(() => {
    if (xp === banked) return
    const id = setTimeout(() => setBanked(xp), xp > banked && animated ? BANK_MS : 0)
    return () => clearTimeout(id)
  }, [xp, banked, animated])
  const shown = animated && xp > banked ? banked : xp

  // Outer ring (viewBox 0–100): the arc covers Pick → current stop; the last quarter closes the circle
  const R = 44
  const C = 2 * Math.PI * R
  const fraction = stop < 0 ? 0 : stop === 0 && tick > 1 && !arrived ? 1 : stop / STOPS.length
  const snap = tick === 0 || (stop === 0 && arrived) // reset without sweeping backwards
  const at = (deg: number) => ({ left: `${50 + R * Math.cos((deg * Math.PI) / 180)}%`, top: `${50 + R * Math.sin((deg * Math.PI) / 180)}%` })
  // Centre ring: XP towards Level 2
  const r = 46
  const c = 2 * Math.PI * r

  return (
    <div className="mx-auto w-full max-w-[460px] px-16 py-12" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} aria-hidden>
      <div ref={ref} className="relative aspect-square w-full">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90">
          <defs>
            <linearGradient id="loop-arc" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--accent)" />
              <stop offset="1" stopColor="var(--xp)" />
            </linearGradient>
          </defs>
          <circle cx="50" cy="50" r={R} fill="none" strokeWidth="1.4" className="stroke-line" />
          <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke="url(#loop-arc)"
            strokeWidth="1.8"
            strokeLinecap="round"
            data-testid="loop-arc"
            style={{ transition: snap ? 'none' : `stroke-dashoffset ${TRAVEL_MS}ms ease-in-out` }}
            strokeDasharray={C}
            strokeDashoffset={C * (1 - fraction)}
            opacity={fraction === 0 ? 0 : 1}
          />
        </svg>

        {/* XP orbs: carried from "Merged" up into the centre */}
        {justMerged && (
          <div key={`orbs-${tick}`} className="absolute top-1/2 left-1/2 z-20 h-[40%] w-0">
            {ORBS.map((o, i) => (
              <span key={i} className="absolute left-0 h-2.5 w-2.5 animate-orb-fly rounded-full bg-xp shadow-[0_0_10px_2px_var(--xp)]" style={{ '--x': o.x, animationDelay: o.delay } as CSSProperties} />
            ))}
          </div>
        )}

        {/* Stops: solid, fixed-size boxes that sit on top of the ring */}
        {STOPS.map((s, i) => {
          const on = atStop(i)
          const passed = i < stop
          return (
            <div key={s.label} className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={at(s.angle)}>
              <span
                className={cx(
                  'relative grid h-14 w-14 place-items-center overflow-hidden rounded-2xl border-2 bg-surface transition-[border-color,box-shadow,color] duration-300',
                  on ? (s.pays ? 'border-xp text-xp shadow-[0_0_28px_-4px_var(--xp)]' : 'border-accent text-accent shadow-[0_0_22px_-6px_var(--accent)]') : passed ? 'border-accent/50 text-accent' : 'border-line-strong text-muted',
                )}
              >
                {/* Tint on top of the solid background, so the ring never shows through */}
                <span className={cx('absolute inset-0 transition-opacity duration-300', s.pays ? 'bg-xp-soft' : 'bg-accent-soft', on ? 'opacity-100' : 'opacity-0')} />
                <s.icon className="relative h-6 w-6" />
              </span>

              {/* What this step earned, floating off the box: "0 XP" (grey) or "+20 XP" (gold) */}
              {on && i !== LEVEL_UP && tick !== CLOSE && (
                <span
                  key={`earn-${tick}`}
                  className={cx(
                    'absolute z-20 inline-flex animate-rise-in items-center', EARN_AT[s.angle],
                    'gap-1 rounded-full border px-2.5 py-1 font-mono font-bold whitespace-nowrap',
                    s.pays ? 'border-xp/60 bg-surface text-sm text-xp shadow-[0_0_20px_-6px_var(--xp)]' : 'border-line bg-surface text-xs text-muted',
                  )}
                >
                  {s.pays ? (
                    <>
                      <Zap className="h-3.5 w-3.5 fill-current" />+{LAPS[merges - 1]} XP
                    </>
                  ) : (
                    '0 XP'
                  )}
                </span>
              )}

              <span className={cx('absolute flex flex-col gap-1', LABEL_AT[s.angle])}>
                <span className={cx('text-xs font-semibold whitespace-nowrap transition-colors', on ? 'text-fg' : 'text-muted')}>{s.label}</span>
                <span className={cx('w-fit rounded-full px-1.5 py-px font-mono text-[10px] font-bold whitespace-nowrap', s.pays ? 'bg-xp-soft text-xp' : 'bg-surface-2 text-muted')}>{s.tag}</span>
              </span>
            </div>
          )
        })}

        {/* Centre: XP so far, with a gold ring filling towards Level 2 */}
        <div className={cx('absolute inset-[23%] grid place-items-center rounded-full bg-surface shadow-2xl transition-shadow duration-700', leveledUp && 'shadow-[0_0_50px_-6px_var(--level)]')}>
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90">
            <circle cx="50" cy="50" r={r} fill="none" strokeWidth="3" className="stroke-surface-2" />
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
              className={leveledUp ? 'stroke-level' : 'stroke-xp'}
              style={{ transition: shown === 0 ? 'none' : 'stroke-dashoffset 700ms ease-out, stroke 500ms' }}
              strokeDasharray={c}
              strokeDashoffset={c * (1 - Math.min(1, shown / GOAL))}
            />
          </svg>
          <div className="relative text-center">
            {leveledUp ? (
              <div key="up" className="animate-pop">
                <Sparkles className="mx-auto h-7 w-7 text-level" />
                <p className="mt-1 font-mono text-[11px] font-bold tracking-[0.2em] text-level uppercase">Level up!</p>
                <p className="text-base font-bold">L2 Explorer</p>
              </div>
            ) : (
              <>
                <p className="font-mono text-[10px] tracking-[0.16em] text-muted uppercase">Your XP</p>
                <p key={shown} className="flex animate-pop items-center justify-center gap-1 font-mono text-4xl font-bold text-xp tabular-nums" data-testid="loop-xp">
                  <Zap className="h-6 w-6 fill-current" />
                  {shown}
                </p>
                <p className="mt-1 text-[11px] text-muted">
                  L1 Rookie | <span className="font-mono">{Math.max(0, GOAL - shown)} XP to go</span>
                </p>
              </>
            )}
          </div>
          {leveledUp &&
            atStop(LEVEL_UP) &&
            BURST.map((b, i) => (
              <svg key={`${tick}-${i}`} viewBox="0 0 40 44" className={cx('absolute h-3.5 w-3.5 animate-burst', i % 2 ? 'text-level' : 'text-xp')} style={{ '--dx': b.dx, '--dy': b.dy } as CSSProperties}>
                <path d="M20 2 37.3 12v20L20 42 2.7 32V12z" fill="currentColor" />
              </svg>
            ))}
        </div>
      </div>
    </div>
  )
}
