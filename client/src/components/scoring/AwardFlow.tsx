import type { ComponentType } from 'react'
import { GitMerge, Link2, RefreshCw, ShieldCheck, Zap, type LucideProps } from 'lucide-react'
import { useAutoCycle } from '../../hooks/useAutoCycle'
import { cx } from '../../utils/cx'
import AutoplayStatus from '../ui/AutoplayStatus'
import GitHubMark from '../ui/GitHubMark'

type Step = { icon: ComponentType<LucideProps>; title: string; text: string }

// How a merge becomes XP: only what a user needs to trust it
const STEPS: Step[] = [
  { icon: GitHubMark as ComponentType<LucideProps>, title: 'You sign in with GitHub', text: 'That’s how we know which pull requests are yours. Nobody else can claim them.' },
  { icon: RefreshCw, title: 'We find your PRs', text: 'Your PRs in other people’s projects are checked when you sign in, and whenever you press Sync.' },
  { icon: GitMerge, title: 'A maintainer merges it', text: 'The merge is the proof: someone who runs the project reviewed your work and accepted it. Merging your own PR doesn’t count.' },
  { icon: Zap, title: 'XP lands, once', text: 'Each merge is scored exactly once, at the price locked when you claimed the issue.' },
]
const INTERVAL = 2600

/** How XP gets awarded: four steps from signing in to XP landing, with the one check that matters (someone else merged it). */
export default function AwardFlow() {
  const cycle = useAutoCycle<HTMLDivElement>(STEPS.length, INTERVAL)
  const at = cycle.index

  return (
    <section aria-labelledby="award-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// how xp reaches you</p>
          <h2 id="award-title" className="mt-2 text-3xl font-bold tracking-tight">
            How do we know you did it?
          </h2>
          <p className="mt-2 max-w-2xl text-muted">No forms, no screenshots. GitHub already records who wrote a PR and who merged it.</p>
        </div>
        <AutoplayStatus running={cycle.running} />
      </div>

      <div {...cycle.bind} className="relative mt-10">
        {/* Connector behind the steps, filling up to the current one */}
        <div aria-hidden className="absolute top-7 right-[12.5%] left-[12.5%] hidden h-1 rounded-full bg-line md:block">
          <div className="h-full rounded-full bg-linear-to-r from-accent to-xp transition-[width] duration-700 ease-out" style={{ width: `${(at / (STEPS.length - 1)) * 100}%` }} />
        </div>

        <ol className="relative grid gap-6 md:grid-cols-4">
          {STEPS.map((s, i) => {
            const on = i === at
            const done = i < at
            const last = i === STEPS.length - 1
            return (
              <li key={s.title}>
                <button type="button" onClick={() => cycle.select(i)} aria-current={on ? 'step' : undefined} className="group flex w-full flex-col items-center text-center">
                  <span
                    className={cx(
                      'relative grid h-14 w-14 place-items-center rounded-2xl border-2 bg-surface transition-all duration-300',
                      on ? (last ? 'border-xp text-xp shadow-[0_0_24px_-6px_var(--xp)]' : 'border-accent text-accent shadow-[0_0_22px_-6px_var(--accent)]') : done ? 'border-accent/50 text-accent' : 'border-line-strong text-muted group-hover:border-muted',
                    )}
                  >
                    <s.icon className="h-6 w-6" />
                    <span className={cx('absolute -top-2 -right-2 grid h-5 w-5 place-items-center rounded-full font-mono text-[10px] font-bold transition-colors', on || done ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted')}>{i + 1}</span>
                  </span>
                  <span className={cx('mt-4 font-semibold transition-colors', on ? 'text-fg' : 'text-muted')}>{s.title}</span>
                  <span className={cx('mt-1 max-w-[15rem] text-sm transition-colors', on ? 'text-muted' : 'text-muted/60')}>{s.text}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="mt-10 flex flex-col gap-3 text-sm sm:flex-row sm:gap-8">
        <p className="flex items-start gap-2 text-muted">
          <Link2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <span>
            <strong className="text-fg">Merged without a PR?</strong> If a maintainer rebased or cherry-picked your work, paste the commit link in your Tracker. It's checked against GitHub.
          </span>
        </p>
        <p className="flex items-start gap-2 text-muted">
          <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-success" />
          <span>
            <strong className="text-fg">Read-only.</strong> OpenXP only reads from GitHub. It never comments, merges or posts for you.
          </span>
        </p>
      </div>
    </section>
  )
}
