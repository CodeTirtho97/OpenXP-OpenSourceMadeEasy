import { Check } from 'lucide-react'
import { cx } from '../../utils/cx'
import LoopRing from './LoopRing'
import { STAGE } from './shared'


const TERMS = [
  { label: 'base', note: 'level × difficulty', rule: 'rule-base', tone: STAGE.base },
  { label: 'repo size', note: 'stars', rule: 'rule-repo', tone: STAGE.repo },
  { label: 'level gap', note: 'below you?', rule: 'rule-gap', tone: STAGE.gap },
  { label: 'bonuses', note: 'new org, 2nd PR', rule: 'rule-bonus', tone: STAGE.bonus },
]

/** The page header: one promise and the game loop. */
export default function ScoringHero() {
  return (
    <section className="grid items-center gap-10 lg:grid-cols-[1fr_1fr]">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// how points work</p>
        <h1 className="mt-2 text-5xl leading-[1.05] font-bold tracking-tight">
          <span className="block">Get a PR merged.</span>
          <span className="block text-xp">Earn XP.</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg text-muted">
          That's the whole idea. You earn XP <strong className="text-fg">only when a pull request is merged</strong>, and nothing you try ever costs you points.
        </p>
        <ul className="mt-6 flex flex-col gap-2.5 text-sm">
          {['Nothing ever costs XP', 'The XP is shown before you start', 'Same rules for everyone'].map((t) => (
            <li key={t} className="flex items-center gap-2">
              <Check aria-hidden className="h-4 w-4 text-success" />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <LoopRing />
    </section>
  )
}

/** The whole formula. Each term is a button that opens its line in the rulebook (`onPick` gets the rule id). */
export function Formula({ onPick }: { onPick: (rule: string) => void }) {
  return (
    <section aria-label="The formula" className="rounded-2xl border border-line bg-bg/40 px-4 py-6">
      <div className="flex flex-wrap items-start justify-center gap-x-2.5 gap-y-4 font-mono text-lg sm:text-xl">
        <span className="pt-2 font-bold text-xp">XP</span>
        <span className="pt-2 text-muted">=</span>
        {TERMS.map((t, i) => (
          <span key={t.label} className="flex items-start gap-2.5">
            {i > 0 && <span className="pt-2 text-muted">{i === 3 ? '+' : '×'}</span>}
            <button type="button" onClick={() => onPick(t.rule)} className="group flex flex-col items-center">
              <span className={cx('rounded-xl border-2 px-3 py-1.5 font-bold transition-transform group-hover:-translate-y-0.5', t.tone.border, t.tone.text, t.tone.soft)}>{t.label}</span>
              <span className="mt-1.5 font-sans text-xs text-muted">{t.note}</span>
            </button>
          </span>
        ))}
      </div>
      <p className="mt-5 text-center text-sm text-muted">
        …unless a{' '}
        <button type="button" onClick={() => onPick('rule-limit')} className="font-semibold text-danger hover:underline">
          fair-play limit
        </button>{' '}
        applies, then it's 0. Click any part to see its rule.
      </p>
    </section>
  )
}
