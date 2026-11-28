import { ArrowDown, ArrowRight, Tag, Zap } from 'lucide-react'
import { useAutoCycle } from '../../hooks/useAutoCycle'
import { TIERS, TIER_LABEL, type LevelConfig, type LevelsResponse, type Tier } from '../../types/scoring'
import { cx } from '../../utils/cx'
import AutoplayStatus from '../ui/AutoplayStatus'
import CountUp from '../ui/CountUp'
import LevelBadge from '../ui/LevelBadge'
import TierBadge from '../TierBadge'

// Three example issues, from small to bigger; titles come from the config's example tasks
const PICKS: { level: number; tier: Tier }[] = [
  { level: 1, tier: 'EASY' },
  { level: 2, tier: 'MEDIUM' },
  { level: 3, tier: 'HARD' },
]
const INTERVAL = 4000

/** One level's row in the price list; `lit` lights the example's difficulty. */
function PriceRow({ level: l, lit, dashed = false }: { level: LevelConfig; lit: Tier | null; dashed?: boolean }) {
  return (
    <tr className={cx('border-t border-line', dashed && 'border-dashed')}>
      <th scope="row" className="py-2.5 text-left font-semibold">
        L{l.level} <span className="font-normal text-muted">{l.name}</span>
      </th>
      {TIERS.map((t) => (
        <td key={t} className="py-1.5 text-right">
          <span className={cx('inline-block rounded-lg px-2 py-1 font-mono tabular-nums transition-all duration-300', lit === t ? 'animate-pop bg-xp font-bold text-bg shadow-[0_0_18px_-4px_var(--xp)]' : 'text-muted')}>
            {l.points[t].toLocaleString()}
          </span>
        </td>
      ))}
    </tr>
  )
}

/** Where a PR's base XP comes from: the issue's level and difficulty, looked up in one small table. */
export default function PriceTag({ config }: { config: LevelsResponse }) {
  const levels = config.levels.levels
  const picks = PICKS.filter((p) => levels.some((l) => l.level === p.level))
  const cycle = useAutoCycle<HTMLDivElement>(picks.length, INTERVAL)
  const p = picks[cycle.index]
  const lvl = levels.find((l) => l.level === p.level)!
  const base = lvl.points[p.tier]
  const title = config.levels.taskExamples[String(p.level)]?.[p.tier] ?? 'An issue'
  // Rows in the price list: the three levels the examples use, a "⋮" gap, then the top level (all of them if there are 4 or fewer)
  const head = levels.length > 4 ? levels.slice(0, 3) : levels
  const tail = levels.length > 4 ? levels.slice(-1) : []
  const skipped = levels.length > 4 ? levels.length - 4 : 0

  return (
    <section aria-labelledby="price-title">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// base xp</p>
      <h2 id="price-title" className="mt-2 text-3xl font-bold tracking-tight">
        Every issue has a price tag
      </h2>
      <p className="mt-2 max-w-2xl text-muted">Each issue gets a level and a difficulty. Together they set its base XP, before anything else is applied.</p>

      <div {...cycle.bind} className="mt-8 grid items-stretch gap-6 lg:grid-cols-[1fr_auto_1fr]">
        {/* The issue, its two tags, and the base XP they make */}
        <div className="flex flex-col rounded-3xl border border-line bg-surface p-6 sm:p-8">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Example issues">
              {picks.map((x, n) => (
                <button
                  key={`${x.level}-${x.tier}`}
                  type="button"
                  role="tab"
                  aria-selected={n === cycle.index}
                  onClick={() => cycle.select(n)}
                  className={cx('rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors', n === cycle.index ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-fg')}
                >
                  L{x.level} {TIER_LABEL[x.tier]}
                </button>
              ))}
            </div>
            <AutoplayStatus running={cycle.running} />
          </div>

          <div key={cycle.index} role="tabpanel" aria-label={`L${p.level} ${TIER_LABEL[p.tier]}`} className="mt-6 flex flex-1 flex-col">
            <div className="animate-fade-up rounded-2xl border border-line bg-bg/40 p-4">
              <p className="font-mono text-[10px] tracking-[0.14em] text-muted uppercase">Issue</p>
              <p className="mt-1 font-semibold">{title}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex animate-pop items-center gap-1.5 rounded-lg bg-level-soft px-2 py-1 text-xs font-semibold text-level" style={{ animationDelay: '200ms' }}>
                  <LevelBadge level={p.level} size="sm" />
                  Level {p.level} | {lvl.name}
                </span>
                <span className="inline-flex animate-pop" style={{ animationDelay: '400ms' }}>
                  <TierBadge tier={p.tier} />
                </span>
              </div>
            </div>

            <ArrowDown aria-hidden className="mx-auto my-3 h-5 w-5 animate-bounce text-muted" />

            <div className="flex items-center justify-between rounded-2xl border border-xp/50 bg-xp-soft px-5 py-4">
              <span className="flex items-center gap-2 text-sm font-semibold text-xp">
                <Tag aria-hidden className="h-4 w-4" /> Base XP
              </span>
              <span className="flex items-center gap-1.5 font-mono text-4xl font-bold text-xp tabular-nums" data-testid="price-base">
                <Zap aria-hidden className="h-7 w-7 fill-current" />
                <CountUp value={base} duration={700} />
              </span>
            </div>
          </div>
        </div>

        <ArrowRight aria-hidden className="hidden h-6 w-6 self-center text-line-strong lg:block" />

        {/* The price list, with the example's cell lit */}
        <div className="flex flex-col rounded-3xl border border-line bg-surface p-6 sm:p-8">
          <p className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase">The price list</p>
          <table className="mt-4 w-full text-sm">
            <caption className="sr-only">Base XP by level and difficulty</caption>
            <thead>
              <tr className="text-left">
                <th scope="col" className="pb-2 font-normal text-muted">
                  Level
                </th>
                {TIERS.map((t) => (
                  <th key={t} scope="col" className="pb-2 text-right font-normal">
                    <TierBadge tier={t} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {head.map((l) => (
                <PriceRow key={l.level} level={l} lit={l.level === p.level ? p.tier : null} />
              ))}
              {skipped > 0 && (
                // A "⋮" under every column, lined up with the level names and the numbers, so the list visibly continues
                <tr className="border-t border-dashed border-line text-muted/50" aria-label={`${skipped} more levels`}>
                  <th scope="row" className="py-0.5 pl-1 text-left text-base leading-none font-normal">
                    ⋮
                  </th>
                  {TIERS.map((t) => (
                    <td key={t} className="py-0.5 text-right text-base leading-none">
                      <span className="inline-block w-[3.25ch] px-2 text-center">⋮</span>
                    </td>
                  ))}
                </tr>
              )}
              {tail.map((l, i) => (
                <PriceRow key={l.level} level={l} lit={l.level === p.level ? p.tier : null} dashed={i === 0} />
              ))}
            </tbody>
          </table>
          <p className="mt-auto pt-5 text-sm text-muted">
            Harder and higher-level issues are worth more.{' '}
            <a href="#guides" className="font-semibold text-accent hover:underline">
              How is an issue's level decided?
            </a>
          </p>
        </div>
      </div>
    </section>
  )
}
