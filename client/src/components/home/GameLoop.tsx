import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import AnimatedSvg from '../ui/AnimatedSvg'
import Reveal from '../ui/Reveal'
import { cx } from '../../utils/cx'

/** Step 1 art: issue rows with a magnifier sweeping over them; one row lights up as the match. */
function FindArt() {
  return (
    <AnimatedSvg viewBox="0 0 320 200" className="w-full">
      {[0, 1, 2, 3].map((i) => {
        const match = i === 1
        return (
          <g key={i} transform={`translate(20 ${22 + i * 42})`}>
            <rect width="280" height="32" rx="8" className={match ? 'fill-accent-soft stroke-accent' : 'fill-surface stroke-line'} strokeWidth="1.5" />
            <circle cx="18" cy="16" r="5" className={match ? 'fill-success' : 'fill-line-strong'} />
            <rect x="32" y="10" width={match ? 120 : 90 + i * 20} height="5" rx="2.5" className={match ? 'fill-fg' : 'fill-line-strong'} />
            <rect x="32" y="19" width="60" height="4" rx="2" className="fill-line" />
            {match && (
              <g className="animate-pop" style={{ animationDelay: '0.6s', transformOrigin: '240px 16px' }}>
                <rect x="212" y="7" width="58" height="18" rx="5" className="fill-xp-soft" />
                <text x="241" y="20" textAnchor="middle" className="fill-xp font-mono text-[10px] font-bold">
                  +20 XP
                </text>
              </g>
            )}
          </g>
        )
      })}
      {/* Magnifier on a sweep */}
      <g>
        <animateTransform attributeName="transform" type="translate" values="40 10; 200 52; 120 110; 40 10" dur="6s" repeatCount="indefinite" />
        <circle cx="40" cy="40" r="20" className="fill-surface/40 stroke-level" strokeWidth="3" />
        <line x1="54" y1="54" x2="68" y2="68" className="stroke-level" strokeWidth="5" strokeLinecap="round" />
      </g>
    </AnimatedSvg>
  )
}

/** Step 2 art: a git graph. A commit dot travels down the feature branch and merges into main. */
function PrArt() {
  const branch = 'M60 140 C 100 140, 100 70, 150 70 L 220 70 C 260 70, 260 140, 290 140'
  return (
    <AnimatedSvg viewBox="0 0 320 200" className="w-full">
      <line x1="20" y1="140" x2="300" y2="140" strokeWidth="4" strokeLinecap="round" className="stroke-line-strong" />
      <path d={branch} fill="none" strokeWidth="4" strokeLinecap="round" strokeDasharray="10 6" className="animate-dash stroke-warn" />
      {[60, 290].map((x) => (
        <circle key={x} cx={x} cy="140" r="9" strokeWidth="3" className="fill-surface stroke-line-strong" />
      ))}
      {[150, 220].map((x) => (
        <circle key={x} cx={x} cy="70" r="8" strokeWidth="3" className="fill-surface stroke-warn" />
      ))}
      <circle r="7" className="fill-accent">
        <animateMotion dur="3.2s" repeatCount="indefinite" path={branch} />
      </circle>
      {/* Merge pulse */}
      <circle cx="290" cy="140" r="9" className="fill-success/40">
        <animate attributeName="r" values="9;22;9" dur="3.2s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0;0;0.8;0" keyTimes="0;0.85;0.9;1" dur="3.2s" repeatCount="indefinite" />
      </circle>
      <text x="22" y="168" className="fill-muted font-mono text-[11px]">
        main
      </text>
      <text x="150" y="48" className="fill-warn font-mono text-[11px]">
        fix/readme-typo
      </text>
      <text x="252" y="176" className="fill-success font-mono text-[11px] font-bold">
        merged ✓
      </text>
    </AnimatedSvg>
  )
}

/** Step 3 art: an XP bar fills, the next level hexagon unlocks and glows. */
function LevelArt() {
  const hex = (cx: number, cy: number, r: number) =>
    `M${cx} ${cy - r} L${cx + r * 0.866} ${cy - r / 2} L${cx + r * 0.866} ${cy + r / 2} L${cx} ${cy + r} L${cx - r * 0.866} ${cy + r / 2} L${cx - r * 0.866} ${cy - r / 2}Z`
  return (
    <AnimatedSvg viewBox="0 0 320 200" className="w-full">
      <path d={hex(70, 80, 34)} strokeWidth="3" className="fill-accent stroke-accent" />
      <text x="70" y="88" textAnchor="middle" className="fill-accent-fg font-mono text-[22px] font-bold">
        1
      </text>
      <g>
        <path d={hex(250, 80, 34)} strokeWidth="3" className="fill-level-soft stroke-level">
          <animate attributeName="stroke-dasharray" values="6 5;6 5;400 0;400 0" keyTimes="0;0.55;0.6;1" dur="4s" repeatCount="indefinite" />
        </path>
        <circle cx="250" cy="80" r="34" className="fill-level/30">
          <animate attributeName="r" values="30;30;30;56" keyTimes="0;0.6;0.62;1" dur="4s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0;0;0.9;0" keyTimes="0;0.6;0.62;1" dur="4s" repeatCount="indefinite" />
        </circle>
        <text x="250" y="88" textAnchor="middle" className="fill-level font-mono text-[22px] font-bold">
          2
        </text>
      </g>
      <line x1="112" y1="80" x2="208" y2="80" strokeWidth="3" strokeDasharray="3 6" strokeLinecap="round" className="stroke-line-strong" />
      {/* XP bar */}
      <rect x="40" y="150" width="240" height="14" rx="7" className="fill-surface-2 stroke-line" strokeWidth="1" />
      <rect x="40" y="150" height="14" rx="7" className="fill-xp">
        <animate attributeName="width" values="40;240;240;40" keyTimes="0;0.55;0.95;1" dur="4s" repeatCount="indefinite" />
      </rect>
      <text x="40" y="186" className="fill-muted font-mono text-[11px]">
        XP
      </text>
      <text x="280" y="186" textAnchor="end" className="fill-xp font-mono text-[11px] font-bold">
        100 / 100
      </text>
    </AnimatedSvg>
  )
}

const STEPS: { title: string; text: string; points: string[]; art: ReactNode; tone: string }[] = [
  {
    title: 'Find an issue at your level',
    text: 'Search live GitHub issues, sorted by level and difficulty, from repos where maintainers actually reply.',
    points: ['Filters by language, stars and topics', 'Shows who else is already on it'],
    art: <FindArt />,
    tone: 'text-level',
  },
  {
    title: 'Ship a pull request',
    text: 'Claim the issue to lock in its XP, then open your PR. OpenXP follows it from review to merge.',
    points: ['Per-repo docs and contributing guides', 'Message templates for your first comment'],
    art: <PrArt />,
    tone: 'text-warn',
  },
  {
    title: 'Earn XP, unlock levels',
    text: 'Every merged PR awards XP. Level up to unlock harder issues that are worth more.',
    points: ['Seven levels, Rookie to Expert', 'Streaks, a heatmap and a weekly goal'],
    art: <LevelArt />,
    tone: 'text-xp',
  },
]

/** Landing page: the loop of finding an issue at your level, shipping a PR and earning XP, step by step. */
export default function GameLoop() {
  return (
    <section aria-labelledby="loop-title" className="relative">
      <Reveal className="mx-auto max-w-2xl text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// the game loop</p>
        <h2 id="loop-title" className="mt-2 text-4xl font-bold tracking-tight">
          Three steps. Repeat. <span className="text-accent">Level up.</span>
        </h2>
      </Reveal>

      <ol className="relative mt-14 space-y-16 md:space-y-8">
        {/* Spine joining the steps */}
        <span aria-hidden className="absolute top-0 bottom-0 left-1/2 hidden w-px -translate-x-1/2 bg-linear-to-b from-transparent via-line-strong to-transparent md:block" />
        {STEPS.map((s, i) => (
          <Reveal as="li" key={s.title} className="relative grid items-center gap-8 md:grid-cols-2 md:gap-16">
            <span aria-hidden className="absolute top-1/2 left-1/2 hidden h-4 w-4 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-accent bg-bg md:block" />
            <div className={cx(i % 2 === 1 && 'md:order-2')}>
              <p className={cx('font-mono text-6xl font-bold opacity-30', s.tone)}>0{i + 1}</p>
              <h3 className="mt-2 text-2xl font-bold">{s.title}</h3>
              <p className="mt-2 text-muted">{s.text}</p>
              <ul className="mt-4 space-y-1.5 text-sm">
                {s.points.map((p) => (
                  <li key={p} className="flex items-center gap-2">
                    <Check aria-hidden className="h-4 w-4 text-accent" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative">
              <div aria-hidden className="absolute inset-[10%] rounded-full bg-accent/10 blur-3xl" />
              <div className="relative">{s.art}</div>
            </div>
          </Reveal>
        ))}
      </ol>
    </section>
  )
}
