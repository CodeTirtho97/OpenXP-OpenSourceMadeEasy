import type { ComponentType, CSSProperties } from 'react'
import { useQueries } from '@tanstack/react-query'
import { ArrowRight, BookOpen, FileCode2, GitFork, HeartPulse, MessageSquare, ShieldCheck, Sprout, Star, Tag, Text, Users, type LucideProps } from 'lucide-react'
import { previewClassify } from '../../api/scoring'
import { useAutoCycle } from '../../hooks/useAutoCycle'
import { TIERS, TIER_LABEL, type ClassifyRequest, type LevelsResponse } from '../../types/scoring'
import { cx } from '../../utils/cx'
import AutoplayStatus from '../ui/AutoplayStatus'
import LevelBadge from '../ui/LevelBadge'
import TierBadge from '../TierBadge'

const INTERVAL = 7500
const FILE_PATH = /[\w\-/]+\.(?:js|ts|tsx|jsx|py|java|go|rs|kt|rb|php|cs|cpp|c|h)\b/g
const filler = (n: number) => ' Steps to reproduce and expected behaviour are described below.'.repeat(Math.ceil(n / 62)).slice(0, n)

// Example issues, from trivial to tricky. The server rates each one with the real classifier.
const EXAMPLES: { title: string; repo: string; req: ClassifyRequest }[] = [
  {
    title: 'Fix typo in the installation guide',
    repo: 'acme/docs',
    req: { labels: ['documentation', 'good first issue'], body: 'The word "dependancy" is misspelled in INSTALL.md.' + filler(150), commentsCount: 1, stars: 900, contributorsCount: 25 },
  },
  {
    title: 'Date picker ignores the browser locale',
    repo: 'acme/ui',
    req: { labels: ['bug'], body: 'In src/components/DatePicker.tsx the format is hard-coded.' + filler(800), commentsCount: 3, stars: 4200, contributorsCount: 120 },
  },
  {
    title: 'Add an --output flag to the export command',
    repo: 'orbit/cli',
    req: { labels: ['enhancement', 'size/S'], body: 'Let users choose where the export goes. See cmd/export.go.' + filler(500), commentsCount: 2, stars: 2600, contributorsCount: 45 },
  },
  {
    title: 'Race condition when the cache expires during a write',
    repo: 'orbit/store',
    req: {
      labels: ['bug', 'performance'],
      body: 'Under load there is a race condition and possible deadlock in src/cache/lru.ts and src/cache/writer.ts.\nat Writer.flush (src/cache/writer.ts:88:12)' + filler(2400),
      commentsCount: 9,
      stars: 28000,
      contributorsCount: 600,
    },
  },
]

const SIGNALS: { key: 'labels' | 'text' | 'discussion' | 'repoSize'; label: string; icon: ComponentType<LucideProps>; what: string }[] = [
  { key: 'labels', label: 'Labels', icon: Tag, what: 'the hardest label wins' },
  { key: 'text', label: 'Issue text', icon: Text, what: 'length, stack traces, file paths, hard keywords' },
  { key: 'discussion', label: 'Discussion', icon: MessageSquare, what: 'comments, needs-design' },
  { key: 'repoSize', label: 'Repo size', icon: Star, what: 'stars and contributors' },
]

const GITHUB_DATA: [ComponentType<LucideProps>, string][] = [
  [Tag, 'Labels'],
  [Text, 'Issue text'],
  [MessageSquare, 'Comments'],
  [Star, 'Stars'],
  [Users, 'Contributors'],
  [GitFork, 'Last commit'],
  [HeartPulse, 'Maintainer reply time'],
  [FileCode2, 'PR merge rate'],
  [ShieldCheck, 'CONTRIBUTING, CoC, CI, licence'],
]

/** How an issue gets its level and difficulty, played on real examples. */
export default function ClassifierSection({ config, embedded = false }: { config: LevelsResponse; embedded?: boolean }) {
  const cycle = useAutoCycle<HTMLDivElement>(EXAMPLES.length, INTERVAL)
  const results = useQueries({ queries: EXAMPLES.map((e) => ({ queryKey: ['classify-preview', e.req], queryFn: () => previewClassify(e.req), staleTime: Infinity })) })
  const ex = EXAMPLES[cycle.index]
  const r = results[cycle.index].data
  const w = config.classifier.weights
  const levels = config.levels.levels
  const finalSlot = r ? (r.level - 1) * 3 + TIERS.indexOf(r.tier) : null
  const paths = (ex.req.body.match(FILE_PATH) ?? []).length
  const keywords = config.classifier.hardKeywords.filter((k) => ex.req.body.toLowerCase().includes(k))
  const delay = (ms: number) => ({ animationDelay: `${ms}ms` }) as CSSProperties

  return (
    <section aria-labelledby="classify-title">
      {!embedded && <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// where the numbers come from</p>}
      <h2 id="classify-title" className={embedded ? 'sr-only' : 'mt-2 text-3xl font-bold tracking-tight'}>
        How an issue gets its level and difficulty
      </h2>
      {!embedded && (
        <p className="mt-2 max-w-3xl text-muted">
          OpenXP reads public data from GitHub and turns four signals into a complexity score from 0 to 100. That score lands in one of {levels.length * 3} slots ({levels.length} levels × 3 difficulties). Below, real
          examples go through the same code that rates every issue you see.
        </p>
      )}

      <div {...cycle.bind} className={cx('@container', !embedded && 'mt-8')}>
        {/* Example picker */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Example issues">
          {EXAMPLES.map((e, i) => (
            <button
              key={e.title}
              type="button"
              role="tab"
              aria-selected={i === cycle.index}
              onClick={() => cycle.select(i)}
              className={cx('rounded-full border px-3 py-1 text-xs transition-colors', i === cycle.index ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-fg')}
            >
              {e.title}
            </button>
          ))}
        </div>
        <div className="mt-3">
          <AutoplayStatus running={cycle.running} />
        </div>

        <div key={cycle.index} role="tabpanel" aria-label={ex.title} className="mt-6 grid gap-4 @5xl:grid-cols-[1fr_auto_1.3fr_auto_1fr]">
          {/* 1. The issue, as GitHub has it */}
          <div className="animate-fade-up rounded-2xl border border-line bg-surface p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">From GitHub</p>
            <p className="mt-2 font-semibold">{ex.title}</p>
            <p className="font-mono text-xs text-muted">
              {ex.repo} · {ex.req.stars.toLocaleString()}★ · {ex.req.contributorsCount} contributors
            </p>
            <p className="mt-3 flex flex-wrap gap-1">
              {ex.req.labels.map((l) => (
                <span key={l} className="rounded-full border border-line-strong px-2 py-0.5 font-mono text-[11px]">
                  {l}
                </span>
              ))}
            </p>
            <ul className="mt-3 space-y-1 font-mono text-xs text-muted">
              <li>{ex.req.body.length.toLocaleString()} characters</li>
              <li>
                {paths} file path{paths === 1 ? '' : 's'}
                {/\bat\s+[^\n(]+\([^)\n]*:\d+/.test(ex.req.body) && ' · stack trace'}
              </li>
              <li>{keywords.length ? `keywords: ${keywords.join(', ')}` : 'no hard keywords'}</li>
              <li>{ex.req.commentsCount} comments</li>
            </ul>
          </div>

          <ArrowRight aria-hidden className="hidden h-5 w-5 self-center text-muted @5xl:block" />

          {/* 2. Four weighted signals */}
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Four signals, weighted</p>
            <ul className="mt-3 space-y-3">
              {SIGNALS.map((s, i) => {
                const part = r?.parts[s.key] ?? 0
                return (
                  <li key={s.key}>
                    <div className="flex items-center gap-2 text-sm">
                      <s.icon aria-hidden className="h-4 w-4 text-level" />
                      <span className="font-semibold">{s.label}</span>
                      <span className="rounded bg-surface-2 px-1.5 font-mono text-[10px] text-muted">{Math.round(w[s.key] * 100)}%</span>
                      <span className="ml-auto font-mono text-xs text-muted">
                        {Math.round(part)} → <span className="font-bold text-fg">+{(w[s.key] * part).toFixed(1)}</span>
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
                      {r && <div className="h-full origin-left animate-bar-fill rounded-full bg-level" style={{ width: `${part}%`, ...delay(150 + i * 180) }} />}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">{s.what}</p>
                  </li>
                )
              })}
            </ul>
            <p className="mt-4 flex items-baseline justify-between border-t border-dashed border-line-strong pt-3 font-mono text-sm">
              <span className="text-muted">complexity</span>
              <span className="text-xl font-bold">{r ? r.complexity.toFixed(1) : '…'}</span>
            </p>
          </div>

          <ArrowRight aria-hidden className="hidden h-5 w-5 self-center text-muted @5xl:block" />

          {/* 3. Slot grid and result */}
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Lands in a slot</p>
            <div className="mt-3 grid grid-cols-[auto_repeat(7,1fr)] gap-1" aria-hidden>
              <span />
              {levels.map((l) => (
                <span key={l.level} className="text-center font-mono text-[10px] text-muted">
                  L{l.level}
                </span>
              ))}
              {TIERS.map((t, ti) => (
                <div key={t} className="contents">
                  <span className="pr-1 font-mono text-[10px] text-muted">{TIER_LABEL[t][0]}</span>
                  {levels.map((l) => {
                    const slot = (l.level - 1) * 3 + ti
                    const final = slot === finalSlot
                    const raw = r && slot === r.slot && !final
                    return (
                      <span
                        key={slot}
                        className={cx('h-5 rounded-[4px]', final ? 'animate-pop bg-accent shadow-[0_0_12px_var(--glow)]' : raw ? 'border border-dashed border-muted' : 'bg-surface-2')}
                        style={final ? delay(950) : undefined}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
            {r && (
              <div className="mt-4 flex animate-fade-up items-center gap-3" style={delay(1100)}>
                <LevelBadge level={r.level} size="md" />
                <div>
                  <p className="font-bold">
                    L{r.level} {levels.find((l) => l.level === r.level)?.name}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                    <TierBadge tier={r.tier} />
                    <span className="font-mono text-xp">{r.basePoints} base XP</span>
                  </p>
                </div>
              </div>
            )}
            {r && (
              <p className="mt-3 text-xs text-muted">
                {r.source === 'MAINTAINER'
                  ? 'A maintainer size label set the difficulty (dashed: where the score alone would have put it).'
                  : r.isDocsOnly
                    ? 'Docs-only issue: kept at Level 2 or below.'
                    : 'Auto-rated from the score.'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* The rules on top, health, and the data we read */}
      {!embedded && (
        <div className="mt-10 grid gap-8 lg:grid-cols-3">
          <div>
            <h3 className="font-semibold">Maintainers have the last word</h3>
            <MaintainerRules config={config} />
          </div>
          <div>
            <h3 className="font-semibold">Repo health, from 0 to 100</h3>
            <HealthBar config={config} />
          </div>
          <div>
            <h3 className="font-semibold">What we read from GitHub</h3>
            <GitHubData />
          </div>
        </div>
      )}
    </section>
  )
}

/** The overrides on top of the score: maintainer labels, docs-only and practice repos. */
export function MaintainerRules({ config }: { config: LevelsResponse }) {
  return (
          <ul className="mt-3 space-y-2.5 text-sm text-muted">
            <li className="flex gap-2">
              <Tag aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>
                A difficulty label like{' '}
                {Object.keys(config.classifier.maintainerOverrides)
                  .slice(0, 3)
                  .map((k, i) => (
                    <span key={k}>
                      {i > 0 && ', '}
                      <code className="font-mono text-xs text-fg">{k}</code>
                    </span>
                  ))}{' '}
                overrides the difficulty (never the level).
              </span>
            </li>
            <li className="flex gap-2">
              <BookOpen aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>Docs-only issues never go above Level 2.</span>
            </li>
            <li className="flex gap-2">
              <Sprout aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>Practice repos are always Level 1, Easy.</span>
            </li>
          </ul>
  )
}

/** Repo health weights as one stacked bar, plus the hide threshold. */
export function HealthBar({ config }: { config: LevelsResponse }) {
  return (
    <div>
          <div className="mt-3 flex h-7 overflow-hidden rounded-lg font-mono text-[10px] font-bold">
            {(
              [
                ['recency', 'Activity', 'bg-accent text-accent-fg'],
                ['reply', 'Replies', 'bg-level text-bg'],
                ['merge', 'Merges', 'bg-xp text-bg'],
                ['community', 'Files', 'bg-success text-bg'],
              ] as const
            ).map(([k, label, tone]) => (
              <span key={k} className={cx('grid place-items-center', tone)} style={{ width: `${config.classifier.health.weights[k] * 100}%` }}>
                {label} {Math.round(config.classifier.health.weights[k] * 100)}%
              </span>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">
            A commit in the last {config.classifier.health.recentDays} days, quick maintainer replies, merged PRs and community files. Repos under {config.classifier.health.hideBelow} are hidden unless you ask for them.
          </p>
    </div>
  )
}

/** Chips for every kind of public GitHub data OpenXP reads. */
export function GitHubData() {
  return (
    <div>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {GITHUB_DATA.map(([I, label]) => (
              <li key={label} className="inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-xs text-muted">
                <I aria-hidden className="h-3.5 w-3.5" />
                {label}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Public data only, read with your own sign-in. Nothing is ever written back.</p>
    </div>
  )
}

/** The four signals as weighted bars. */
export function SignalWeights({ config }: { config: LevelsResponse }) {
  const w = config.classifier.weights
  return (
    <ul className="space-y-4">
      {SIGNALS.map((s, i) => (
        <li key={s.key}>
          <div className="flex items-center gap-2 text-sm">
            <s.icon aria-hidden className="h-4 w-4 text-level" />
            <span className="font-semibold">{s.label}</span>
            <span className="ml-auto font-mono font-bold text-level">{Math.round(w[s.key] * 100)}%</span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full origin-left animate-bar-fill rounded-full bg-level" style={{ width: `${(w[s.key] / Math.max(...Object.values(w))) * 100}%`, animationDelay: `${i * 150}ms` }} />
          </div>
          <p className="mt-1 text-xs text-muted">{s.what}</p>
        </li>
      ))}
    </ul>
  )
}
