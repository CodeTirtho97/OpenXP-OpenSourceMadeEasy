import { useEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react'
import { Compass, Cpu, Crown, Footprints, Hammer, Lock, Quote, RotateCcw, Sparkles, Sprout, Target, Trophy, Unlock, Wrench, Zap, type LucideProps } from 'lucide-react'
import { TIERS, TIER_LABEL, type LevelsResponse, type Tier } from '../../types/scoring'
import { cx } from '../../utils/cx'
import { prefersMotion } from '../../utils/motion'
import { useLoopStep } from '../../hooks/useLoopStep'
import AutoplayStatus from '../ui/AutoplayStatus'
import CountUp from '../ui/CountUp'

// Flavour per level number (names and numbers come from the config)
const FLAVOUR: Record<number, { icon: ComponentType<LucideProps>; tagline: string; quip: string }> = {
  1: { icon: Sprout, tagline: 'Your first merges: docs, typos, tiny fixes.', quip: 'Achievement unlocked: Hello, World. Every legend starts at the spawn point.' },
  2: { icon: Compass, tagline: 'Finding your way around real codebases.', quip: 'The map is bigger than you thought. Good thing you packed a compass.' },
  3: { icon: Wrench, tagline: 'Bug fixes that span more than one file.', quip: 'Bugs have started to fear you. Mostly the small ones. For now.' },
  4: { icon: Hammer, tagline: 'Features built end to end.', quip: "You don't just play the game anymore. You're adding new levels to it." },
  5: { icon: Target, tagline: 'Deep work in one area of a project.', quip: 'Main-character energy, in one corner of the codebase.' },
  6: { icon: Cpu, tagline: 'Trusted with performance and architecture.', quip: 'Maintainers know your username. Boss fights unlocked.' },
  7: { icon: Crown, tagline: 'The issues maintainers save for experts.', quip: "Final boss? You're the one they call for it." },
}
// What makes a task Easy, Medium or Hard *at this level* (matches the example tasks in levels.json)
const WHY: Record<number, Record<Tier, string>> = {
  1: { EASY: 'You just learn the flow: fork, change one line, open a PR.', MEDIUM: 'A real project, but a tiny change: one word or one link.', HARD: 'You write something new, like a short example or a docs section.' },
  2: { EASY: 'A comment or docstring: the code itself doesn’t change.', MEDIUM: 'You write new test code without touching the logic.', HARD: 'You hunt down why something breaks, then fix it.' },
  3: { EASY: 'A real bug, but in one file and flagged for newcomers.', MEDIUM: 'The fix spreads over a few files, and tests prove it works.', HARD: 'No hints: you reproduce a user’s report and find the cause yourself.' },
  4: { EASY: 'A small, contained addition like a new option or flag.', MEDIUM: 'A whole small feature: code, tests and docs.', HARD: 'You change how existing code works and measure the result.' },
  5: { EASY: 'Still a bug fix, but in a big, busy project with high standards.', MEDIUM: 'A feature in a large project, where reviews are thorough.', HARD: 'You change code that much of the project depends on.' },
  6: { EASY: 'Mostly talking first: you propose a change and get it approved.', MEDIUM: 'Your feature crosses module boundaries.', HARD: 'Security, concurrency or speed in code that everything runs through.' },
  7: { EASY: 'You help the maintainers: triage issues and review other PRs.', MEDIUM: 'You own a feature from idea to merge.', HARD: 'A project big enough for a mentorship program.' },
}
const TIER_TONE: Record<Tier, { text: string; border: string; bars: number }> = {
  EASY: { text: 'text-success', border: 'border-t-success', bars: 1 },
  MEDIUM: { text: 'text-warn', border: 'border-t-warn', bars: 2 },
  HARD: { text: 'text-danger', border: 'border-t-danger', bars: 3 },
}
// Autoplay timing: a badge pops and the bar fills a third of the way, three times, then the card changes
const FIRST_BADGE_MS = 1600
const BADGE_MS = 1300
const ARRIVE_MS = 1200
const FILL_MS = 1100
const PICK_FILL_MS = 1200
const BADGE_TIERS: Tier[] = ['MEDIUM', 'HARD', 'EASY']
const HEX = 'M20 2 37.3 12v20L20 42 2.7 32V12z'
type Levels = LevelsResponse['levels']['levels']

/** Signal bars: 1 easy, 2 medium, 3 hard. */
function Signal({ bars }: { bars: number }) {
  return (
    <svg viewBox="0 0 14 12" aria-hidden className="h-3.5 w-4">
      {[0, 1, 2].map((i) => (
        <rect key={i} x={i * 5} y={8 - i * 4} width="3.5" height={4 + i * 4} rx="1" fill="currentColor" opacity={i < bars ? 1 : 0.2} />
      ))}
    </svg>
  )
}

/** A ladder: every second the next level's icon climbs onto its rung, Rookie at the bottom; then it starts over. */
function LadderArt({ levels, tone }: { levels: Levels; tone: (i: number) => string }) {
  const RUNG = 24
  const { ref, step } = useLoopStep<HTMLDivElement>(levels.length, 1000, 2500)
  return (
    <div ref={ref} className="relative w-20 shrink-0" style={{ height: levels.length * RUNG + 8 }} aria-hidden>
      <span className="absolute inset-y-0 left-2 w-1 rounded-full bg-line-strong" />
      <span className="absolute inset-y-0 right-2 w-1 rounded-full bg-line-strong" />
      {levels.map((l, i) => {
        const Icon = (FLAVOUR[l.level] ?? FLAVOUR[1]).icon
        const on = i < step
        const newest = i === step - 1
        return (
          <div key={l.level} className="absolute inset-x-2" style={{ bottom: 6 + i * RUNG }}>
            <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-line-strong" />
            {on && (
              <span key={`${i}-${step === levels.length ? 'full' : 'climb'}`} className="relative mx-auto grid h-5 w-5 animate-pop place-items-center rounded-md text-bg" style={{ background: tone(i) }}>
                {newest && <span className="absolute -inset-1 animate-pulse-ring rounded-md" style={{ background: tone(i) }} />}
                <Icon className="relative h-3 w-3" strokeWidth={2.5} />
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Coin stacks, one per level: coins drop in layer by layer until each stack reaches its level's Easy reward. */
function CoinArt({ levels }: { levels: Levels }) {
  const max = Math.max(...levels.map((l) => l.points.EASY))
  const LAYERS = 8
  const { ref, step } = useLoopStep<HTMLDivElement>(LAYERS, 350, 2600)
  return (
    <div ref={ref} className="shrink-0" aria-hidden>
      <svg viewBox="0 0 112 64" className="h-16 w-28 overflow-visible">
        {levels.map((l, i) => {
          const coins = Math.min(step, 1 + Math.round((l.points.EASY / max) * (LAYERS - 1)))
          const x = 8 + i * 16
          return (
            <g key={l.level}>
              <ellipse cx={x} cy="62" rx="6" ry="1.5" className="fill-line" />
              {Array.from({ length: coins }, (_, c) => {
                const y = 56 - c * 6
                return (
                  <g key={c} className="animate-coin-drop">
                    <rect x={x - 6} y={y} width="12" height="4" className="fill-xp" opacity="0.7" />
                    <ellipse cx={x} cy={y + 4} rx="6" ry="2" className="fill-xp" opacity="0.7" />
                    <ellipse cx={x} cy={y} rx="6" ry="2" className="fill-xp stroke-bg" strokeWidth="0.6" />
                  </g>
                )
              })}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** A trophy with twinkling sparkles. */
function TrophyArt() {
  return (
    <div className="relative grid h-16 w-20 shrink-0 place-items-center" aria-hidden>
      <span className="absolute inset-2 rounded-full bg-xp/20 blur-xl" />
      <Trophy className="relative h-12 w-12 text-xp" strokeWidth={1.8} />
      <Sparkles className="absolute top-0 right-1 h-4 w-4 animate-pulse text-xp" />
      <Sparkles className="absolute bottom-1 left-1 h-3 w-3 animate-pulse text-xp [animation-delay:700ms]" />
    </div>
  )
}

/** Three stat tiles above the path. */
function Stats({ levels, tone }: { levels: Levels; tone: (i: number) => string }) {
  const first = levels[0]
  const top = levels[levels.length - 1]
  // Each tile has its own colour; hovering makes its border glow in that colour
  const tile = 'relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl border bg-surface p-5 transition-[border-color,box-shadow] duration-300'
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <div className={cx(tile, 'border-level/40 hover:border-level hover:shadow-[0_0_28px_-6px_var(--level)]')}>
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Climb the ladder</p>
          <p className="mt-2 text-2xl font-bold">
            <span className="font-mono">{levels.length}</span> levels
          </p>
          <p className="mt-1 text-sm text-muted">
            {first.name} at the bottom, {top.name} at the top. Every merge is a step up.
          </p>
        </div>
        <LadderArt levels={levels} tone={tone} />
      </div>

      <div className={cx(tile, 'border-success/40 hover:border-success hover:shadow-[0_0_28px_-6px_var(--success)]')}>
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Same effort, bigger payout</p>
          <p className="mt-2 font-mono text-2xl font-bold">
            {first.points.EASY} <span className="text-muted">→</span> <span className="text-xp">{top.points.EASY}</span> XP
          </p>
          <p className="mt-1 text-sm text-muted">
            An Easy task pays {Math.round(top.points.EASY / first.points.EASY)}× more at {top.name} than for a {first.name}.
          </p>
        </div>
        <CoinArt levels={levels} />
      </div>

      <div className={cx(tile, 'border-xp/40 hover:border-xp hover:shadow-[0_0_28px_-6px_var(--xp)]')}>
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">The big one</p>
          <p className="mt-2 font-mono text-2xl font-bold text-xp">{top.points.HARD.toLocaleString()} XP</p>
          <p className="mt-1 text-sm text-muted">
            One Hard task at {top.name}. Worth {Math.round(top.points.HARD / first.points.EASY)} of a {first.name}’s easiest tasks.
          </p>
        </div>
        <TrophyArt />
      </div>
    </div>
  )
}

/**
 * The level path. An XP bar runs from the first level to the last. While on screen it climbs on its own:
 * "+XP" badges pop and the bar fills a step after each one; when it reaches a level, that level's card
 * appears. Clicking a level moves the bar there (forwards or backwards), then shows its card.
 */
export default function LevelPath({ config }: { config: LevelsResponse['levels'] }) {
  const levels = config.levels
  const last = levels.length - 1
  const top = levels[last]
  const pos = (i: number) => Math.sqrt(levels[Math.min(i, last)].minPoints / top.minPoints) * 100 // square root: early levels stay visible
  // Each level's colour, blending lime → cyan → gold like the bar
  const tone = (i: number) => {
    const t = i / Math.max(1, last)
    return t <= 0.5 ? `color-mix(in oklab, var(--level) ${Math.round(t * 200)}%, var(--accent))` : `color-mix(in oklab, var(--xp) ${Math.round((t - 0.5) * 200)}%, var(--level))`
  }

  const animated = prefersMotion()
  const [reached, setReached] = useState(0) // the bar has arrived at (or is travelling to) this level
  const [sub, setSub] = useState(0) // badges popped (0–3) on the way to the next level
  const [shown, setShown] = useState(0) // the level whose card is shown
  const [picked, setPicked] = useState(false) // the user took over: no more autoplay
  const [fillMs, setFillMs] = useState(FILL_MS)
  const [held, setHeld] = useState(false)
  const [inView, setInView] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const running = animated && inView && !held && !picked && reached < last

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // Autoplay: badge → fill a third, three times → arrive → show the card
  useEffect(() => {
    if (!running) return
    const id =
      sub < 3
        ? setTimeout(
            () => {
              setFillMs(FILL_MS)
              setSub((s) => s + 1)
            },
            sub === 0 ? FIRST_BADGE_MS : BADGE_MS,
          )
        : setTimeout(() => {
            setReached((r) => r + 1)
            setShown((r) => r + 1)
            setSub(0)
          }, ARRIVE_MS)
    return () => clearTimeout(id)
  }, [running, sub, reached])

  // After a click, the card changes once the bar has arrived
  useEffect(() => {
    if (!picked || shown === reached) return
    const id = setTimeout(() => setShown(reached), PICK_FILL_MS)
    return () => clearTimeout(id)
  }, [picked, reached, shown])

  const pick = (i: number) => {
    setPicked(true)
    setSub(0)
    setFillMs(PICK_FILL_MS)
    setReached(i)
    if (!animated) setShown(i) // nothing to wait for without motion
  }
  const replay = () => {
    setPicked(false)
    setSub(0)
    setFillMs(PICK_FILL_MS)
    setReached(0)
    setShown(0)
  }

  const width = pos(reached) + (pos(reached + 1) - pos(reached)) * (reached < last ? sub / 3 : 0)
  const l = levels[shown]
  const next = levels[shown + 1]
  const merges = next ? Math.ceil((next.minPoints - l.minPoints) / l.points.MEDIUM) : null
  const f = FLAVOUR[l.level] ?? FLAVOUR[1]
  const why = WHY[l.level]
  const unlocks =
    shown === 0
      ? `Level ${l.level} issues, plus Level ${l.level + 1} Easy issues from day one`
      : next
        ? `Level ${l.level} issues, plus a preview of Level ${next.level} Easy issues`
        : `Level ${l.level} issues: the hardest work there is`

  return (
    <div className="space-y-6">
      <Stats levels={levels} tone={tone} />

      <div ref={ref} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
        {/* Small controls, outside the panel */}
        <div className="mb-2 flex h-5 items-center justify-end gap-4 px-1">
          {animated && !picked && reached < last ? <AutoplayStatus running={running} /> : <span className="font-mono text-[10px] text-muted/60">click a level to travel there</span>}
          {(picked || reached > 0) && (
            <button type="button" onClick={replay} className="inline-flex items-center gap-1 font-mono text-[10px] text-muted/60 hover:text-fg">
              <RotateCcw aria-hidden className="h-3 w-3" /> replay
            </button>
          )}
        </div>

        <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
          {/* The track */}
          <div className="relative px-5 pt-20 sm:px-6">
            <div className="relative h-3.5 rounded-full bg-bg shadow-[inset_0_1px_3px_rgb(0_0_0/0.45)] ring-1 ring-line">
              <div
                className="absolute inset-y-0 left-0 rounded-full shadow-[0_0_18px_-2px_var(--glow)] transition-[width] ease-in-out"
                style={{
                  width: `${width}%`,
                  transitionDuration: `${fillMs}ms`,
                  backgroundImage: 'linear-gradient(90deg, var(--accent), var(--level) 50%, var(--xp))',
                  backgroundSize: `${(100 / Math.max(width, 1)) * 100}% 100%`,
                }}
              >
                {width > 0 && <span className="absolute top-1/2 -right-1 h-5 w-5 -translate-y-1/2 rounded-full bg-white/80 blur-[6px]" />}
              </div>

              {/* "+XP" badges: each one pops just before the bar fills to it */}
              {animated &&
                !picked &&
                reached < last &&
                BADGE_TIERS.slice(0, sub).map((t, j) => (
                  <span
                    key={`${reached}-${j}`}
                    aria-hidden
                    className="pointer-events-none absolute -top-16 inline-flex animate-float-up items-center gap-0.5 rounded-full border border-xp/50 bg-surface px-2 py-0.5 font-mono text-[11px] font-bold whitespace-nowrap text-xp shadow-lg"
                    style={{ left: `${pos(reached) + (pos(reached + 1) - pos(reached)) * ((j + 1) / 3)}%` }}
                  >
                    <Zap className="h-3 w-3 fill-current" />+{levels[reached].points[t]} XP
                  </span>
                ))}

              {/* Level markers */}
              {levels.map((lv, i) => {
                const done = i <= reached
                const on = i === reached
                const Icon = (FLAVOUR[lv.level] ?? FLAVOUR[1]).icon
                return (
                  <div key={lv.level} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${pos(i)}%` }}>
                    <span className={cx('absolute -top-8 left-1/2 -translate-x-1/2 rounded-md px-1.5 py-px font-mono text-[10px] font-bold whitespace-nowrap transition-colors', done ? 'bg-xp-soft text-xp' : 'text-muted/70')}>
                      {lv.minPoints.toLocaleString()} XP
                    </span>
                    <button
                      type="button"
                      onClick={() => pick(i)}
                      aria-pressed={on}
                      aria-label={`${lv.name}, level ${lv.level}`}
                      title={`L${lv.level} ${lv.name}`}
                      className={cx('relative grid h-11 w-10 place-items-center transition-transform duration-300', on ? 'scale-125' : 'hover:scale-110')}
                      style={{ color: tone(i) }}
                    >
                      {on && <span className="absolute inset-0 animate-pulse-ring rounded-full bg-current opacity-40" />}
                      <svg viewBox="0 0 40 44" className="absolute inset-0 h-full w-full">
                        <path d={HEX} className={done ? '' : 'fill-surface-2 stroke-line-strong'} fill={done ? 'currentColor' : undefined} stroke={done ? 'currentColor' : undefined} strokeWidth="2" />
                      </svg>
                      <Icon aria-hidden className={cx('relative h-4 w-4 transition-colors duration-500', done ? 'text-bg' : 'text-muted/60')} strokeWidth={2.5} />
                      {!done && (
                        <span className="absolute -right-1 -bottom-1 grid h-4 w-4 place-items-center rounded-full bg-surface ring-1 ring-line-strong">
                          <Lock aria-hidden className="h-2.5 w-2.5 text-muted" />
                        </span>
                      )}
                    </button>
                  </div>
                )
              })}
            </div>

            <div className="relative mt-8 hidden h-9 sm:block" aria-hidden>
              {levels.map((lv, i) => (
                <span key={lv.level} className={cx('absolute -translate-x-1/2 text-center leading-tight whitespace-nowrap transition-opacity duration-500', i <= reached ? 'opacity-100' : 'opacity-45')} style={{ left: `${pos(i)}%` }}>
                  <span className="block font-mono text-[10px] text-muted">L{lv.level}</span>
                  <span className={cx('block text-xs font-semibold', i === reached ? 'text-fg' : 'text-muted')}>{lv.name}</span>
                </span>
              ))}
            </div>
          </div>

          {/* The level card: one design for every level; only the content changes */}
          <article key={shown} aria-labelledby={`lvl-${l.level}`} aria-live="polite" className="relative mt-8 overflow-hidden rounded-2xl border border-line bg-bg/40" style={{ '--lvl': tone(shown) } as CSSProperties}>
            {/* How far along the road this level sits, as the card's top edge */}
            <div className="h-1 bg-surface-2" aria-hidden>
              <div className="h-full origin-left animate-bar-fill" style={{ width: `${Math.max(2, pos(shown))}%`, background: 'var(--lvl)' }} />
            </div>

            {/* "Unlocks at" chip, pinned to the card's top-right corner */}
            <span
              className="absolute top-4 right-4 inline-flex animate-fade-up items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold sm:top-5 sm:right-6"
              style={{ color: 'var(--lvl)', background: 'color-mix(in oklab, var(--lvl) 14%, transparent)' }}
            >
              <Zap aria-hidden className="h-3 w-3 fill-current" />
              {l.minPoints === 0 ? 'Start here' : `Unlocks at ${l.minPoints.toLocaleString()} XP`}
            </span>

            <div className="flex flex-wrap items-center gap-5 p-5 pr-36 sm:p-6 sm:pr-44">
              <span className="grid h-16 w-16 shrink-0 animate-pop place-items-center rounded-2xl text-bg shadow-[0_10px_30px_-10px_var(--lvl)]" style={{ background: 'var(--lvl)' }}>
                <f.icon aria-hidden className="h-8 w-8" strokeWidth={2.5} />
              </span>
              <div className="min-w-0 flex-1 animate-fade-up">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Level {l.level}</p>
                <h3 id={`lvl-${l.level}`} className="text-2xl font-bold">
                  {l.name}
                </h3>
                <p className="text-sm text-muted">{f.tagline}</p>
              </div>
            </div>

            {/* The quip, framed by quote marks */}
            <figure className="relative mx-5 mb-6 animate-fade-up px-10 sm:mx-6" style={{ animationDelay: '150ms' }}>
              <Quote aria-hidden className="absolute top-0 left-0 h-7 w-7 -scale-x-100 opacity-70" style={{ color: 'var(--lvl)' }} fill="currentColor" strokeWidth={0} />
              <blockquote className="text-base leading-relaxed font-medium italic">{f.quip}</blockquote>
              <Quote aria-hidden className="absolute right-0 bottom-0 h-7 w-7 opacity-70" style={{ color: 'var(--lvl)' }} fill="currentColor" strokeWidth={0} />
            </figure>

            {/* What each difficulty pays here, and what makes it that difficulty at this level */}
            <div className="border-t border-line px-5 py-5 sm:px-6">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">What a merged PR earns here</p>
              <ul className="mt-4 grid gap-3 md:grid-cols-3" aria-label={`${l.name} rewards`}>
                {TIERS.map((t, i) => (
                  <li key={t} className={cx('animate-fade-up rounded-xl border border-t-4 border-line bg-surface p-4', TIER_TONE[t].border)} style={{ animationDelay: `${200 + i * 120}ms` }}>
                    <p className={cx('flex items-center gap-2 text-sm font-semibold', TIER_TONE[t].text)}>
                      <Signal bars={TIER_TONE[t].bars} />
                      {TIER_LABEL[t]}
                    </p>
                    <p className="mt-2 font-mono text-2xl font-bold">
                      <CountUp value={l.points[t]} /> XP
                    </p>
                    <p className="mt-3 text-sm">
                      <span className="text-muted">e.g. </span>
                      {config.taskExamples[String(l.level)]?.[t]}
                    </p>
                    {why && (
                      <p className="mt-1.5 text-xs text-muted">
                        <span className={cx('font-semibold', TIER_TONE[t].text)}>Why {TIER_LABEL[t].toLowerCase()}: </span>
                        {why[t]}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {/* What this level opens up, and the road to the next */}
            <div className="grid gap-px border-t border-line bg-line sm:grid-cols-2">
              <p className="flex items-start gap-2.5 bg-surface/80 px-5 py-3.5 text-sm sm:px-6">
                <Unlock aria-hidden className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--lvl)' }} />
                <span>
                  <span className="block text-xs font-semibold tracking-wide text-muted uppercase">You can take</span>
                  {unlocks}
                </span>
              </p>
              <p className="flex items-start gap-2.5 bg-surface/80 px-5 py-3.5 text-sm sm:px-6">
                <Footprints aria-hidden className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--lvl)' }} />
                <span>
                  <span className="block text-xs font-semibold tracking-wide text-muted uppercase">{next ? `Road to ${next.name}` : 'The summit'}</span>
                  {next ? `About ${merges} Medium merges, or fewer Hard ones` : 'Top of the ladder. The hardest issues are yours.'}
                </span>
              </p>
            </div>
          </article>
        </div>
      </div>
    </div>
  )
}
