import type { ComponentType } from 'react'
import { useQueries } from '@tanstack/react-query'
import { ArrowDown, ArrowRight, ArrowUp, BookOpen, Building2, Repeat2, Rocket, ShieldAlert, Sprout, Star, TrendingDown, Zap, type LucideProps } from 'lucide-react'
import { previewPoints } from '../../api/scoring'
import { useAutoCycle } from '../../hooks/useAutoCycle'
import type { LevelsResponse, PreviewRequest } from '../../types/scoring'
import { cx } from '../../utils/cx'
import AutoplayStatus from '../ui/AutoplayStatus'
import CountUp from '../ui/CountUp'
import TierBadge from '../TierBadge'
import { DEFAULT_FORM } from './shared'

// The PR everything is applied to: an L3 Medium issue in a mid-sized repo, at your own level
const BASE: PreviewRequest = { ...DEFAULT_FORM, userLevel: 3, issueLevel: 3, tier: 'MEDIUM', stars: 1000 }
const INTERVAL = 4500

type Mod = { id: string; kind: 'up' | 'down'; icon: ComponentType<LucideProps>; name: string; effect: string; why: string; req: PreviewRequest }

function mods(config: LevelsResponse): Mod[] {
  const s = config.scoring
  const bands = s.repoMultipliers
  const top = bands[bands.length - 1]
  const low = bands[0]
  return [
    {
      id: 'popular',
      kind: 'up',
      icon: Star,
      name: 'Popular repo',
      effect: `×${top.multiplier}`,
      why: `Projects with ${bands[bands.length - 2].maxStarsExclusive!.toLocaleString()}★ or more have bigger reviews and higher standards, so they pay more.`,
      req: { ...BASE, stars: 8000 },
    },
    { id: 'org', kind: 'up', icon: Building2, name: 'First PR in a new org', effect: `+${s.bonusFirstPrInNewOrg}`, why: 'Your first merged PR somewhere new earns a bonus. Exploring pays.', req: { ...BASE, firstInOrg: true } },
    { id: 'repeat', kind: 'up', icon: Repeat2, name: 'Second PR in the same repo', effect: '+ base', why: "Coming back to a project earns the task's base points again.", req: { ...BASE, mergedInRepo: 1 } },
    {
      id: 'tiny',
      kind: 'down',
      icon: Sprout,
      name: 'Tiny repo',
      effect: `×${low.multiplier}`,
      why: `Very small or brand-new projects (under ${low.maxStarsExclusive!.toLocaleString()}★) pay less.`,
      req: { ...BASE, stars: 50 },
    },
    { id: 'below', kind: 'down', icon: TrendingDown, name: 'Below your level', effect: `×${s.belowLevelFactor}`, why: 'An issue below your level still counts, for less. Keep climbing.', req: { ...BASE, userLevel: 4 } },
    {
      id: 'docs',
      kind: 'down',
      icon: BookOpen,
      name: `Docs-only after Level ${s.docsOnlyMaxUserLevel}`,
      effect: '→ 0',
      why: `Docs-only PRs stop earning once you pass Level ${s.docsOnlyMaxUserLevel}, so nobody can farm XP with typo fixes. They still show in your Tracker.`,
      req: { ...BASE, docsOnly: true },
    },
  ]
}

/** A power-up or penalty card; lit when it's the one applied. */
function ModButton({ mod, on, onSelect }: { mod: Mod; on: boolean; onSelect: () => void }) {
  const good = mod.kind === 'up'
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={on}
      className={cx(
        'flex w-full items-center gap-3 rounded-xl border bg-surface p-3 text-left transition-all duration-300',
        on ? (good ? 'border-success shadow-[0_0_24px_-8px_var(--success)]' : 'border-danger shadow-[0_0_24px_-8px_var(--danger)]') : 'border-line hover:border-line-strong',
      )}
    >
      <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-lg', good ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
        <mod.icon aria-hidden className="h-4.5 w-4.5" />
      </span>
      <span className="min-w-0 flex-1 text-sm font-semibold">{mod.name}</span>
      <span className={cx('shrink-0 font-mono text-sm font-bold', good ? 'text-success' : 'text-danger')}>{mod.effect}</span>
    </button>
  )
}

/** One PR, and the power-ups and penalties that change what it's worth, applied one at a time. */
export default function XpModifiers({ config }: { config: LevelsResponse }) {
  const list = mods(config)
  const cycle = useAutoCycle<HTMLDivElement>(list.length, INTERVAL)
  const results = useQueries({ queries: [BASE, ...list.map((m) => m.req)].map((req) => ({ queryKey: ['points-preview', req], queryFn: () => previewPoints(req), staleTime: Infinity })) })
  const base = results[0].data?.points
  const m = list[cycle.index]
  const after = results[cycle.index + 1].data?.points
  const up = m.kind === 'up'

  const button = (mod: Mod, n: number) => <ModButton key={mod.id} mod={mod} on={n === cycle.index} onSelect={() => cycle.select(n)} />
  return (
    <section aria-labelledby="mods-title">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// power-ups and penalties</p>
      <h2 id="mods-title" className="mt-2 text-3xl font-bold tracking-tight">
        What changes the number
      </h2>
      <p className="mt-2 max-w-2xl text-muted">Every merged PR starts from its base XP. A few things push it up or down. Here's each one on the same PR.</p>

      <div {...cycle.bind} className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        {/* The PR, with one modifier applied */}
        <div className="flex flex-col rounded-3xl border border-line bg-surface p-6 sm:p-8">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase">Your merged PR</p>
              <p className="mt-1 text-lg font-semibold">Fix a flaky date test</p>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="rounded bg-level-soft px-1.5 font-mono font-bold text-level">L{BASE.issueLevel}</span>
                <TierBadge tier={BASE.tier} />
                <span>{BASE.stars.toLocaleString()}★ repo | you're Level {BASE.userLevel}</span>
              </p>
            </div>
            <AutoplayStatus running={cycle.running} />
          </div>

          {/* Applied modifier */}
          <div key={`chip-${m.id}`} className="mt-6 animate-pop self-start">
            <span className={cx('inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold', up ? 'border-success/50 bg-success-soft text-success' : 'border-danger/50 bg-danger-soft text-danger')}>
              {up ? <Rocket aria-hidden className="h-4 w-4" /> : <ShieldAlert aria-hidden className="h-4 w-4" />}
              {up ? 'Power-up' : 'Penalty'}: {m.name}
              <span className="font-mono">{m.effect}</span>
            </span>
          </div>

          {/* Base → result */}
          <div className="mt-6 flex flex-wrap items-center gap-4" aria-live="polite">
            <div>
              <p className="font-mono text-[10px] tracking-[0.14em] text-muted uppercase">Base</p>
              <p className="font-mono text-3xl font-bold text-muted tabular-nums" data-testid="mod-base">
                {base ?? '…'} <span className="text-base">XP</span>
              </p>
            </div>
            <ArrowRight aria-hidden className="h-6 w-6 text-line-strong" />
            <div key={m.id}>
              <p className={cx('font-mono text-[10px] tracking-[0.14em] uppercase', up ? 'text-success' : 'text-danger')}>With it</p>
              <p className={cx('flex items-center gap-2 font-mono text-5xl font-bold tabular-nums', up ? 'text-success' : 'text-danger')} data-testid="mod-after">
                <Zap aria-hidden className="h-8 w-8 fill-current" />
                {after === undefined ? '…' : <CountUp value={after} duration={700} />}
                <span className="text-xl">XP</span>
                {up ? <ArrowUp aria-hidden className="h-7 w-7 animate-bounce" /> : <ArrowDown aria-hidden className="h-7 w-7 animate-bounce" />}
              </p>
            </div>
          </div>

          <p key={`why-${m.id}`} className="mt-auto animate-fade-up border-t border-line pt-5 text-sm text-muted">
            {m.why}
          </p>
        </div>

        {/* The modifiers */}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
          <div>
            <p className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-[0.14em] text-success uppercase">
              <Rocket aria-hidden className="h-3.5 w-3.5" /> Power-ups
            </p>
            <div className="space-y-2">
              {list.map((mod, n) => mod.kind === 'up' && button(mod, n))}
            </div>
          </div>
          <div>
            <p className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-[0.14em] text-danger uppercase">
              <ShieldAlert aria-hidden className="h-3.5 w-3.5" /> Penalties
            </p>
            <div className="space-y-2">
              {list.map((mod, n) => mod.kind === 'down' && button(mod, n))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
