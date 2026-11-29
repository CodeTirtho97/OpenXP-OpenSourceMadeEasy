import { retryUnlessClientError } from '../../api/client'
import { useAutoCycle } from '../../hooks/useAutoCycle'
import AutoplayStatus from '../ui/AutoplayStatus'
import { useQuery } from '@tanstack/react-query'
import { Lock, Zap } from 'lucide-react'
import { fetchLevels } from '../../api/scoring'
import { TIERS, TIER_LABEL, type LevelConfig } from '../../types/scoring'
import TierBadge from '../scoring/TierBadge'
import Reveal from '../ui/Reveal'
import { cx } from '../../utils/cx'

// Shown until /api/config/levels answers (mirrors server/src/config/levels.json)
const FALLBACK: LevelConfig[] = [
  { level: 1, name: 'Rookie', minPoints: 0, points: { EASY: 10, MEDIUM: 20, HARD: 40 } },
  { level: 2, name: 'Explorer', minPoints: 100, points: { EASY: 20, MEDIUM: 40, HARD: 70 } },
  { level: 3, name: 'Fixer', minPoints: 300, points: { EASY: 50, MEDIUM: 80, HARD: 120 } },
  { level: 4, name: 'Builder', minPoints: 700, points: { EASY: 100, MEDIUM: 150, HARD: 220 } },
  { level: 5, name: 'Specialist', minPoints: 1500, points: { EASY: 150, MEDIUM: 250, HARD: 350 } },
  { level: 6, name: 'Architect', minPoints: 3000, points: { EASY: 300, MEDIUM: 450, HARD: 650 } },
  { level: 7, name: 'Expert', minPoints: 6000, points: { EASY: 500, MEDIUM: 700, HARD: 1000 } },
]

const INTERVAL = 3200

/** A staircase of levels. It steps through them on its own; pointing at a step shows what it takes and what each difficulty pays there. */
export default function LevelLadder() {
  const { data } = useQuery({ queryKey: ['levels'], queryFn: fetchLevels, retry: retryUnlessClientError, staleTime: Infinity })
  const levels = data?.levels?.levels?.length ? data.levels.levels : FALLBACK
  const cycle = useAutoCycle<HTMLDivElement>(levels.length, INTERVAL)
  const current = levels[cycle.index] ?? levels[0]
  const picked = current.level
  const maxHard = Math.max(...levels.map((l) => l.points.HARD))

  return (
    <section aria-labelledby="ladder-title">
      <Reveal className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// progression</p>
          <h2 id="ladder-title" className="mt-2 text-4xl font-bold tracking-tight">
            {levels.length} levels. Each one <span className="text-level">unlocks more</span>.
          </h2>
        </div>
        <p className="max-w-sm text-sm text-muted">Start as a Rookie on easy fixes. Every level opens harder issues that pay more XP. Point at a level to see its rewards.</p>
      </Reveal>

      <Reveal delay={100} className="mt-10">
        <div {...cycle.bind}>
        <div className="flex items-end gap-2 sm:gap-3" role="group" aria-label="Levels">
          {levels.map((l, i) => {
            const active = l.level === picked
            return (
              <button
                key={l.level}
                type="button"
                aria-pressed={active}
                onClick={() => cycle.select(i)}
                onMouseEnter={() => cycle.select(i)}
                className="group flex flex-1 flex-col items-center gap-2 focus-visible:outline-offset-4"
              >
                <span className={cx('font-mono text-[10px] transition-colors sm:text-xs', active ? 'text-level' : 'text-muted')}>{l.name}</span>
                <span
                  className={cx(
                    'relative flex w-full origin-bottom items-start justify-center rounded-t-xl border-x border-t pt-3 transition-all duration-300',
                    active ? 'border-level bg-level-soft' : 'border-line bg-surface group-hover:border-line-strong',
                  )}
                  style={{ height: `${56 + i * 26}px` }}
                >
                  <span className={cx('grid h-9 w-9 place-items-center transition-transform duration-300', active && '-translate-y-1 scale-110')}>
                    <svg viewBox="0 0 40 44" className={cx('absolute h-9 w-9', active ? 'text-level' : i === 0 ? 'text-accent' : 'text-line-strong')} aria-hidden>
                      <path d="M20 2 37.3 12v20L20 42 2.7 32V12z" fill="currentColor" fillOpacity={active ? 0.25 : 0.12} stroke="currentColor" strokeWidth="2.5" />
                    </svg>
                    <span className={cx('relative font-mono text-sm font-bold', active ? 'text-level' : i === 0 ? 'text-accent' : 'text-muted')}>{l.level}</span>
                  </span>
                  {i > 0 && !active && <Lock aria-hidden className="absolute bottom-2 h-3 w-3 text-muted/60" />}
                </span>
              </button>
            )
          })}
        </div>
        <div className="h-px bg-line-strong" />

        {/* Detail for the picked level */}
        <div className="mt-3">
          <AutoplayStatus running={cycle.running} />
        </div>

        {/* Announce changes only when the user picked the level, not on every auto step */}
        <div key={current.level} className="mt-6 grid animate-fade-up gap-6 md:grid-cols-[1fr_2fr]" aria-live={cycle.running ? 'off' : 'polite'}>
          <div>
            <p className="font-mono text-xs text-muted">Level {current.level}</p>
            <p className="text-3xl font-bold">{current.name}</p>
            <p className="mt-1 flex items-center gap-1 font-mono text-sm text-xp">
              <Zap aria-hidden className="h-4 w-4 fill-current" />
              {current.minPoints === 0 ? 'Where everyone starts' : `Reached at ${current.minPoints.toLocaleString()} XP`}
            </p>
          </div>
          <ul className="space-y-2.5">
            {TIERS.map((t) => (
              <li key={t} className="grid grid-cols-[5.5rem_1fr_4.5rem] items-center gap-3">
                <TierBadge tier={t} />
                <span className="h-2.5 overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line">
                  <span
                    className={cx('block h-full origin-left animate-bar-fill rounded-full', t === 'EASY' ? 'bg-success' : t === 'MEDIUM' ? 'bg-warn' : 'bg-danger')}
                    style={{ width: `${(current.points[t] / maxHard) * 100}%` }}
                  />
                </span>
                <span className="text-right font-mono text-sm font-bold">
                  {current.points[t]} XP<span className="sr-only"> for a {TIER_LABEL[t]} task</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        </div>
      </Reveal>
    </section>
  )
}
