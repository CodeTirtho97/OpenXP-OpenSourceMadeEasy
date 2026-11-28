import { useState, type ReactNode } from 'react'
import { FileJson, Lock } from 'lucide-react'
import type { LevelsResponse } from '../../types/scoring'
import { cx } from '../../utils/cx'
import { starRange } from './shared'

type Line = { id?: string; code: ReactNode; comment?: string; title?: string; explain?: ReactNode; tone?: string }

const K = ({ children }: { children: ReactNode }) => <span className="text-level">"{children}"</span>
const N = ({ children }: { children: ReactNode }) => <span className="text-xp">{children}</span>

/** The real scoring.json, shown as code with live values. Pointing at a line explains it in plain words. */
export default function Rulebook({ config, embedded = false, focus }: { config: LevelsResponse; embedded?: boolean; /** Id of the rule line to select first, e.g. rule-repo */ focus?: string }) {
  const s = config.scoring
  const bands = s.repoMultipliers
  const first = config.levels.levels[0]

  const lines: Line[] = [
    { code: <span className="text-muted">{'{'}</span> },
    {
      id: 'rule-base',
      code: <span className="text-muted">// base = levels.json → points[level][difficulty]</span>,
      title: 'Base points',
      tone: 'text-level',
      explain: (
        <>
          Every task starts from its level and difficulty. A Level {first.level} Medium task is worth {first.points.MEDIUM} XP; see the level path above for every value.
        </>
      ),
    },
    {
      id: 'rule-repo',
      code: (
        <>
          {'  '}
          <K>repoMultipliers</K>: [
        </>
      ),
      title: 'Repo size multiplier',
      tone: 'text-accent',
      explain: (
        <>
          {bands.map((m, i) => (
            <span key={i} className="block">
              {starRange(i, bands)} ×{m.multiplier}
            </span>
          ))}
          <span className="mt-2 block">
            Bigger projects mean bigger reviews, so they pay more. A 40 XP task in a {starRange(bands.length - 1, bands)} repo is worth {40 * bands[bands.length - 1].multiplier}.
          </span>
        </>
      ),
    },
    ...bands.map(
      (m, i): Line => ({
        code: (
          <>
            {'    { '}
            <K>maxStarsExclusive</K>: <N>{m.maxStarsExclusive === null ? 'null' : m.maxStarsExclusive}</N>, <K>multiplier</K>: <N>{m.multiplier}</N>
            {' }'}
            {i < bands.length - 1 ? ',' : ''}
          </>
        ),
        comment: starRange(i, bands),
      }),
    ),
    { code: <>{'  ],'}</> },
    {
      id: 'rule-gap',
      code: (
        <>
          {'  '}
          <K>belowLevelFactor</K>: <N>{s.belowLevelFactor}</N>,
        </>
      ),
      comment: 'tasks under your level',
      title: `Below your level: ×${s.belowLevelFactor}`,
      tone: 'text-warn',
      explain: <>Tasks under your current level still count, for less. A Level 2 player taking a Level 1 task earns half its points. Keep climbing.</>,
    },
    {
      id: 'rule-bonus',
      code: (
        <>
          {'  '}
          <K>bonusFirstPrInNewOrg</K>: <N>{s.bonusFirstPrInNewOrg}</N>,
        </>
      ),
      comment: 'first PR to a new organisation',
      title: `+${s.bonusFirstPrInNewOrg} XP for a new organisation`,
      tone: 'text-success',
      explain: <>The first time one of your PRs is merged in an organisation you haven't contributed to before. Exploring new projects pays.</>,
    },
    {
      code: (
        <>
          {'  '}
          <K>bonusRepeatRepoFactor</K>: <N>{s.bonusRepeatRepoFactor}</N>,
        </>
      ),
      comment: '2nd merged PR in the same repo',
      title: 'Second merged PR in the same repo',
      tone: 'text-success',
      explain: <>Your second merged PR in a repo earns a bonus equal to the task's base points (×{s.bonusRepeatRepoFactor}). Not for docs-only PRs, so typo fixes can't farm it.</>,
    },
    {
      id: 'rule-limit',
      code: (
        <>
          {'  '}
          <K>maxEasyPerRepoPerLevel</K>: <N>{s.maxEasyPerRepoPerLevel}</N>,
        </>
      ),
      comment: 'easy-task cap',
      title: 'Easy-task cap',
      tone: 'text-danger',
      explain: <>Easy tasks stop earning XP after {s.maxEasyPerRepoPerLevel} PRs in the same repo at your level. Time to try something harder.</>,
    },
    {
      code: (
        <>
          {'  '}
          <K>docsOnlyMaxUserLevel</K>: <N>{s.docsOnlyMaxUserLevel}</N>,
        </>
      ),
      comment: 'docs-only cap',
      title: 'Docs-only cap',
      tone: 'text-danger',
      explain: <>Docs-only PRs stop earning XP once you pass Level {s.docsOnlyMaxUserLevel}. They are still tracked and still count on your profile.</>,
    },
    {
      code: (
        <>
          {'  '}
          <K>practiceRepoPoints</K>: <N>{s.practiceRepoPoints}</N>,
        </>
      ),
      comment: 'the practice repo pays…',
      title: `Practice repo: ${s.practiceRepoPoints} XP`,
      tone: 'text-success',
      explain: <>Your first PR to the practice repo (first-contributions) earns {s.practiceRepoPoints} XP, so you can learn the flow safely.</>,
    },
    {
      code: (
        <>
          {'  '}
          <K>practiceRepoMaxScored</K>: <N>{s.practiceRepoMaxScored}</N>
        </>
      ),
      comment: '…once',
      title: 'Practice repo: once',
      tone: 'text-success',
      explain: <>Only {s.practiceRepoMaxScored} practice PR scores. After that it's real projects.</>,
    },
    { code: <span className="text-muted">{'}'}</span> },
  ]

  const explained = lines.filter((l) => l.explain)
  const [active, setActive] = useState(() => explained.find((x) => x.id === focus) ?? explained[0])

  return (
    <section aria-labelledby="rules-title">
      {!embedded && <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// the rulebook</p>}
      <h2 id="rules-title" className={embedded ? 'sr-only' : 'mt-2 text-3xl font-bold tracking-tight'}>
        How a merged PR is scored
      </h2>
      {!embedded && <p className="mt-2 max-w-2xl text-muted">No hidden logic: this is the actual configuration file, with its live values. Point at a line to read it in plain words.</p>}

      <div className="@container"><div className={cx("grid gap-6 @4xl:grid-cols-[1.4fr_1fr]", !embedded && "mt-8")}>
        {/* The file */}
        <div className="overflow-hidden rounded-2xl border border-line-strong bg-bg shadow-xl shadow-black/10">
          <div className="flex items-center gap-2 border-b border-line bg-surface px-4 py-2 font-mono text-xs text-muted">
            <FileJson aria-hidden className="h-3.5 w-3.5 text-xp" /> server/src/config/scoring.json
          </div>
          <ol className="overflow-x-auto py-3 font-mono text-[13px] leading-7">
            {lines.map((l, i) => {
              const explained = Boolean(l.explain)
              const on = explained && active === l
              const Row = explained ? 'button' : 'div'
              return (
                <li key={i} id={l.id} className="scroll-mt-28">
                  <Row
                    {...(explained ? { type: 'button' as const, onMouseEnter: () => setActive(l), onFocus: () => setActive(l), onClick: () => setActive(l), 'aria-pressed': on } : {})}
                    className={cx('flex w-full min-w-max items-center pr-4 text-left whitespace-pre transition-colors', explained && 'cursor-pointer hover:bg-surface-2/70', on && 'bg-accent-soft')}
                  >
                    <span className={cx('w-12 shrink-0 border-r pr-3 text-right text-[11px] select-none', on ? 'border-accent text-accent' : 'border-line text-muted/60')}>{i + 1}</span>
                    <span className="pl-4">{l.code}</span>
                    {l.comment && <span className="pl-3 text-muted/70">{`// ${l.comment}`}</span>}
                  </Row>
                </li>
              )
            })}
          </ol>
        </div>

        {/* Plain words */}
        <div className="@4xl:sticky @4xl:top-24 @4xl:self-start">
          <div key={active?.title} className="animate-fade-up rounded-2xl border border-line bg-surface p-6" aria-live="polite">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">In plain words</p>
            <h3 className={cx('mt-2 text-xl font-bold', active?.tone)}>{active?.title}</h3>
            <p className="mt-3 text-sm leading-relaxed text-muted">{active?.explain}</p>
          </div>
          <p className="mt-4 flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-sm">
            <Lock aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-level" />
            <span>
              <strong>Locked at claim.</strong> <span className="text-muted">The task's level and points are locked when you claim it, so they never change if the issue is reclassified later.</span>
            </span>
          </p>
          <p className="mt-3 px-1 text-xs text-muted">Everyone plays by the same rules: Free and Pro earn XP exactly the same way.</p>
        </div>
      </div>
      </div>
    </section>
  )
}
