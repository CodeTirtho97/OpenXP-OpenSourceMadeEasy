import { useState, type ComponentType, type ReactNode } from 'react'
import { ArrowRight, BookOpen, Building2, Calculator, FileJson, GitMerge, Repeat2, ScanSearch, Sprout, Star, TrendingDown, type LucideProps } from 'lucide-react'
import type { LevelsResponse, PreviewRequest } from '../../types/scoring'
import { cx } from '../../utils/cx'
import GuideModal, { type GuidePage } from '../ui/GuideModal'
import ClassifierSection, { GitHubData, HealthBar, MaintainerRules, SignalWeights } from './ClassifierSection'
import { Formula } from './ScoringHero'
import Rulebook from './Rulebook'
import XpEngine from './XpEngine'
import { DEFAULT_FORM, starRange } from './shared'

type GuideId = 'rated' | 'rules' | 'engine'

/** A short paragraph at the top of a guide page. */
const Lead = ({ children }: { children: ReactNode }) => <p className="mb-6 text-muted">{children}</p>

/** A rule row: icon, the effect in big type, and a sentence. */
function RuleRow({ icon: I, tone, value, title, children }: { icon: ComponentType<LucideProps>; tone: string; value: string; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4 rounded-2xl border border-line bg-bg/40 p-4">
      <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', tone)}>
        <I aria-hidden className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-semibold">{title}</span>
          <span className="font-mono text-lg font-bold">{value}</span>
        </p>
        <p className="mt-1 text-sm text-muted">{children}</p>
      </div>
    </li>
  )
}

/** How to use the XP engine, in the engine's own stage colours (left column of its guide). */
function EngineTips() {
  const tips: [string, string][] = [
    ['bg-level', 'Pick the issue’s level and difficulty'],
    ['bg-accent', 'Slide the repo’s stars'],
    ['bg-warn', 'Set your own level'],
    ['bg-success', 'Switch bonuses on and off'],
    ['bg-danger', 'Try a limit to see a 0'],
  ]
  return (
    <div>
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Try this</p>
      <ol className="mt-3 space-y-3 text-sm">
        {tips.map(([dot, text], i) => (
          <li key={text} className="flex items-center gap-3">
            <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-[11px] font-bold text-bg', dot)}>{i + 1}</span>
            <span className="text-muted">{text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-6 rounded-xl bg-surface px-3 py-2.5 text-xs text-muted">The receipt at the bottom shows every step of the sum.</p>
    </div>
  )
}

/** "Want the details?" as three guide cards. Each opens a two-column modal: the pages on the left, one page at a time on the right. */
export default function Guides({ config }: { config: LevelsResponse }) {
  const [open, setOpen] = useState<GuideId | null>(null)
  const [page, setPage] = useState(0)
  const [focus, setFocus] = useState<string | undefined>(undefined)
  const [form, setForm] = useState<PreviewRequest>(DEFAULT_FORM)
  const s = config.scoring
  const bands = s.repoMultipliers
  const levels = config.levels.levels

  const guides: Record<GuideId, { title: string; hook: string; icon: ComponentType<LucideProps>; tone: string; glow: string; pages: GuidePage[]; side?: ReactNode }> = {
    rated: {
      title: 'How issues are rated',
      hook: 'From GitHub data to a level and difficulty, in five steps.',
      icon: ScanSearch,
      tone: 'text-level',
      glow: 'border-level/40 hover:border-level hover:shadow-[0_0_28px_-6px_var(--level)]',
      pages: [
        {
          title: 'It starts with public GitHub data',
          body: (
            <>
              <Lead>Every issue you see comes with a bit of public context from GitHub. That's all OpenXP needs to judge it.</Lead>
              <GitHubData />
            </>
          ),
        },
        {
          title: 'Four signals make a difficulty score',
          body: (
            <>
              <Lead>Each signal is scored from 0 to 100, then weighted. Labels matter most, because maintainers chose them.</Lead>
              <SignalWeights config={config} />
              <p className="mt-6 rounded-xl bg-surface-2 px-4 py-3 text-sm">
                The total lands in one of <strong>{levels.length * 3} slots</strong>: {levels.length} levels × 3 difficulties.
              </p>
            </>
          ),
        },
        {
          title: 'Watch it rate real issues',
          body: (
            <>
              <Lead>Pick an example. It goes through the same code that rates every issue in Explore.</Lead>
              <ClassifierSection config={config} embedded />
            </>
          ),
        },
        {
          title: 'Maintainers have the last word',
          body: (
            <>
              <Lead>The score is a starting point. A few rules sit on top of it.</Lead>
              <MaintainerRules config={config} />
            </>
          ),
        },
        {
          title: 'Only healthy repos make the cut',
          body: (
            <>
              <Lead>A great issue in a dead repo goes nowhere. Every repo gets a health score from 0 to 100.</Lead>
              <HealthBar config={config} />
            </>
          ),
        },
      ],
    },
    rules: {
      title: 'The rulebook',
      hook: 'The formula, every bonus and every limit. No hidden rules.',
      icon: FileJson,
      tone: 'text-warn',
      glow: 'border-warn/40 hover:border-warn hover:shadow-[0_0_28px_-6px_var(--warn)]',
      pages: [
        {
          title: 'The whole formula',
          body: (
            <>
              <Lead>One line decides what every merged PR is worth. Click a part to see its rule.</Lead>
              <Formula
                onPick={(rule) => {
                  setFocus(rule)
                  setPage(4)
                }}
              />
            </>
          ),
        },
        {
          title: 'Bigger repos pay more',
          body: (
            <>
              <Lead>Popular projects have bigger reviews and higher standards, so their tasks are worth more.</Lead>
              <ul className="grid gap-3 @md:grid-cols-3">
                {bands.map((m, i) => (
                  <li key={i} className={cx('rounded-2xl border p-4 text-center', m.multiplier > 1 ? 'border-success/40 bg-success-soft' : m.multiplier < 1 ? 'border-warn/40 bg-warn-soft' : 'border-line bg-bg/40')}>
                    <Star aria-hidden className="mx-auto text-xp" style={{ width: 14 + i * 8, height: 14 + i * 8 }} fill="currentColor" />
                    <p className="mt-2 font-mono text-2xl font-bold">×{m.multiplier}</p>
                    <p className="text-sm text-muted">{starRange(i, bands)}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-sm text-muted">
                Example: a 40 XP task in a {starRange(bands.length - 1, bands)} repo is worth <strong className="text-fg">{40 * bands[bands.length - 1].multiplier} XP</strong>.
              </p>
            </>
          ),
        },
        {
          title: 'Bonuses',
          body: (
            <>
              <Lead>Extra XP for exploring new places and for coming back.</Lead>
              <ul className="space-y-3">
                <RuleRow icon={Building2} tone="bg-success-soft text-success" value={`+${s.bonusFirstPrInNewOrg} XP`} title="A new organisation">
                  Your first merged PR in an organisation you haven't contributed to before.
                </RuleRow>
                <RuleRow icon={Repeat2} tone="bg-success-soft text-success" value="+ base again" title="A second PR in the same repo">
                  Your second merged PR in a repo earns its base points again. Not for docs-only PRs.
                </RuleRow>
                <RuleRow icon={Sprout} tone="bg-success-soft text-success" value={`${s.practiceRepoPoints} XP`} title="The practice repo">
                  Your first PR to first-contributions counts, once, so you can learn the flow safely.
                </RuleRow>
              </ul>
            </>
          ),
        },
        {
          title: 'Fair-play limits',
          body: (
            <>
              <Lead>A few limits keep the game fair, so nobody can farm XP with tiny repeat fixes.</Lead>
              <ul className="space-y-3">
                <RuleRow icon={TrendingDown} tone="bg-warn-soft text-warn" value={`×${s.belowLevelFactor}`} title="Below your level">
                  Tasks under your current level still count, for less. Keep climbing.
                </RuleRow>
                <RuleRow icon={Repeat2} tone="bg-danger-soft text-danger" value="0 XP" title="Easy-task cap">
                  Easy tasks stop earning after {s.maxEasyPerRepoPerLevel} PRs in the same repo at your level.
                </RuleRow>
                <RuleRow icon={BookOpen} tone="bg-danger-soft text-danger" value="0 XP" title="Docs-only cap">
                  Docs-only PRs stop earning once you pass Level {s.docsOnlyMaxUserLevel}. They still show in your Tracker.
                </RuleRow>
                <RuleRow icon={GitMerge} tone="bg-danger-soft text-danger" value="0 XP" title="Merged by yourself">
                  A PR you merge yourself, or a commit in a repo you own, doesn't count: XP needs someone else to accept the work.
                </RuleRow>
              </ul>
            </>
          ),
        },
        {
          title: 'Straight from the config',
          body: (
            <>
              <Lead>This is the real file that scores every PR, with its live values. Point at a line to read it in plain words.</Lead>
              <Rulebook key={focus ?? 'none'} config={config} embedded focus={focus} />
            </>
          ),
        },
      ],
    },
    engine: {
      title: 'Run your own numbers',
      hook: 'Change any input and watch a score build up, stage by stage.',
      icon: Calculator,
      tone: 'text-accent',
      glow: 'border-accent/40 hover:border-accent hover:shadow-[0_0_28px_-6px_var(--accent)]',
      side: <EngineTips />,
      pages: [
        {
          title: 'The XP engine',
          body: (
            <>
              <Lead>Pretend a PR just got merged. The total is calculated by the same code that scores real PRs.</Lead>
              <XpEngine config={config} form={form} onChange={setForm} />
            </>
          ),
        },
      ],
    },
  }

  const openGuide = (id: GuideId) => {
    setFocus(undefined)
    setPage(0)
    setOpen(id)
  }
  const g = open ? guides[open] : null

  return (
    <>
      <ul className="grid gap-4 md:grid-cols-3">
        {(Object.keys(guides) as GuideId[]).map((id) => {
          const x = guides[id]
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => openGuide(id)}
                aria-label={`Open guide: ${x.title}`}
                className={cx('group flex h-full w-full flex-col rounded-2xl border bg-surface p-5 text-left transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-1', x.glow)}
              >
                <span className={cx('grid h-12 w-12 place-items-center rounded-2xl bg-surface-2 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110', x.tone)}>
                  <x.icon aria-hidden className="h-6 w-6" />
                </span>
                <span className="mt-4 block text-lg font-bold">{x.title}</span>
                <span className="mt-1 block flex-1 text-sm text-muted">{x.hook}</span>
                <span className="mt-5 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-muted">{x.pages.length === 1 ? 'interactive' : `${x.pages.length} short pages`}</span>
                  <span className={cx('inline-flex items-center gap-1 text-sm font-semibold', x.tone)}>
                    Open guide <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {g && <GuideModal title={g.title} icon={g.icon} tone={g.tone} pages={g.pages} side={g.side} page={page} onPage={setPage} onClose={() => setOpen(null)} />}
    </>
  )
}
