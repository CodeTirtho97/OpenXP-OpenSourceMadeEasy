import type { ComponentType } from 'react'
import { Link } from 'react-router'
import { ArrowRight, ArrowUpRight, Check, Clock, Compass, GitPullRequest, Lock, Search, Star, Trophy, Zap, type LucideProps } from 'lucide-react'
import type { StarterStep, Suggestions } from '../../types/suggestions'
import { cx } from '../../utils/cx'
import SuggestionCard from '../SuggestionCard'
import { buttonClass } from '../ui/buttonClass'
import ProgressBar from '../ui/ProgressBar'

type Path = NonNullable<Suggestions['starterPath']>

/** What each step asks for, in plain words, and how to start it. Keyed by the server's step ids (server/src/suggest/suggestions.ts). */
const GUIDE: Record<StarterStep['id'], { icon: ComponentType<LucideProps>; what: string; time: string; reward: string; unlocks: string }> = {
  practice: {
    icon: GitPullRequest,
    what: 'Add your name to a practice repo. It walks you through fork, branch, commit and pull request, with nothing to break.',
    time: '~10 minutes',
    reward: '+10 XP, once',
    unlocks: 'Your first merged PR',
  },
  'first-real': {
    icon: Search,
    what: 'Pick an easy issue in a beginner-friendly project, claim it on Explore to lock in its XP, then open your pull request.',
    time: 'a few days, with review',
    reward: 'XP by difficulty',
    unlocks: 'Your first real contribution',
  },
  'level-2': {
    icon: Trophy,
    what: 'Every merged pull request counts toward it. Level 2 opens harder issues that pay more XP.',
    time: 'a few merges',
    reward: 'Harder, better-paid issues',
    unlocks: 'Level 2 Explorer',
  },
}

/** The button for the step you're on. */
function StepAction({ step, path }: { step: StarterStep; path: Path }) {
  if (step.id === 'practice') {
    const url = step.url ?? path.repos.find((r) => r.practice)?.url
    return url ? (
      <a href={url} target="_blank" rel="noreferrer" className={buttonClass('primary', 'sm', 'group')}>
        Open the practice repo
        <ArrowUpRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </a>
    ) : null
  }
  if (step.id === 'first-real')
    return (
      <Link to="/explore" className={buttonClass('primary', 'sm', 'group')}>
        <Compass aria-hidden className="h-3.5 w-3.5" />
        Find an easy issue
        <ArrowRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
      </Link>
    )
  return (
    <Link to="/how-it-works" className={buttonClass('secondary', 'sm', 'group')}>
      See what Level 2 unlocks
      <ArrowRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
    </Link>
  )
}

/** Steps as a vertical quest line: done ones collapse, the current one opens up, later ones wait. */
function QuestLine({ path, xp }: { path: Path; xp: number }) {
  const current = path.steps.findIndex((s) => !s.done)
  const goal = xp + path.pointsToGo
  return (
    <ol className="relative space-y-2">
      {path.steps.map((s, i) => {
        const g = GUIDE[s.id]
        const isCurrent = i === current
        const locked = !s.done && !isCurrent
        const last = i === path.steps.length - 1
        return (
          <li key={s.id} className="relative flex gap-4">
            {/* Node and the line down to the next one */}
            <div className="relative flex flex-col items-center">
              <span className="relative grid h-9 w-9 shrink-0 place-items-center">
                {isCurrent && <span aria-hidden className="absolute inset-0 animate-pulse-ring rounded-full bg-accent/40" />}
                <span
                  aria-hidden
                  className={cx(
                    'relative z-10 grid h-9 w-9 place-items-center rounded-full font-mono text-sm font-bold',
                    s.done ? 'animate-pop bg-success text-bg' : isCurrent ? 'bg-accent text-accent-fg shadow-[0_0_18px_-4px_var(--accent)]' : 'border-2 border-dashed border-line-strong text-muted',
                  )}
                >
                  {s.done ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
                </span>
              </span>
              {!last && <span aria-hidden className={cx('mt-1 w-0.5 flex-1 origin-top animate-grow-down rounded-full', s.done ? 'bg-success' : 'bg-line')} />}
            </div>

            <div className={cx('min-w-0 flex-1', last ? 'pb-0' : 'pb-5')}>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1.5">
                <span className={cx('font-mono text-[10px] uppercase tracking-[0.14em]', isCurrent ? 'text-accent' : 'text-muted')}>
                  Step {i + 1} | {s.done ? 'done' : isCurrent ? 'you are here' : 'up next'}
                </span>
                {locked && <Lock aria-hidden className="h-3 w-3 text-muted/70" />}
              </p>
              <h4 className={cx('mt-0.5 font-semibold', s.done && 'text-muted line-through', locked && 'text-muted', isCurrent && 'text-lg')}>
                {s.title}
                <span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span>
              </h4>

              {isCurrent && (
                <div className="mt-2 animate-fade-up">
                  <p className="max-w-md text-sm text-muted">{g.what}</p>
                  {s.id === 'level-2' && (
                    <div className="mt-3 max-w-sm">
                      <ProgressBar value={xp} max={goal} label="Progress to Level 2" tone="xp" shimmer />
                      <p className="mt-1.5 font-mono text-xs text-muted">
                        {xp} / {goal} XP
                      </p>
                    </div>
                  )}
                  <p className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2 py-1 text-muted">
                      <Clock aria-hidden className="h-3 w-3" /> {g.time}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-xp-soft px-2 py-1 font-semibold text-xp">
                      <Zap aria-hidden className="h-3 w-3 fill-current" /> {g.reward}
                    </span>
                  </p>
                  <div className="mt-4">
                    <StepAction step={s} path={path} />
                  </div>
                </div>
              )}
              {locked && <p className="mt-0.5 text-xs text-muted">Unlocks: {g.unlocks}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * The main quest for new players, from a first practice PR to Level 2.
 * Left: what to do now. Right: where to do it (the starter repos, and easy issues in them when there are some).
 */
export default function StarterPath({ path, xp }: { path: Path; xp: number }) {
  return (
    <section aria-label="Starter path" className="relative overflow-hidden rounded-3xl border border-line bg-surface p-6 sm:p-8">
      <div aria-hidden className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle at 0% 0%, var(--accent-soft), transparent 35%), radial-gradient(circle at 100% 100%, var(--xp-soft), transparent 40%)' }} />
      <div className="relative grid gap-10 lg:grid-cols-[1.05fr_1fr]">
        <QuestLine path={path} xp={xp} />

        {/* Where to start */}
        <div className="lg:border-l lg:border-line lg:pl-10">
          <h4 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Where to start | beginner-friendly repos</h4>
          <ul className="mt-2 divide-y divide-line">
            {path.repos.map((r, n) => (
              <li key={r.fullName}>
                <a href={r.url} target="_blank" rel="noreferrer" className="group flex items-start gap-3 py-3 transition-colors hover:text-accent">
                  <span className="pt-0.5 font-mono text-xs text-muted">0{n + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-mono text-sm font-semibold">{r.fullName}</span>
                      {r.practice && <span className="rounded-md bg-level-soft px-1.5 py-px text-[10px] font-semibold text-level">practice</span>}
                      {r.stars !== null && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-muted">
                          <Star aria-hidden className="h-3 w-3" />
                          {r.stars.toLocaleString()}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">{r.note ?? r.description}</span>
                  </span>
                  <ArrowUpRight aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent" />
                </a>
              </li>
            ))}
          </ul>

          <h4 className="mt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Easy issues in these repos</h4>
          {path.starterIssues.length > 0 ? (
            <ul className="mt-3 grid gap-3">
              {path.starterIssues.map((i) => (
                <SuggestionCard key={i.id} issue={i} />
              ))}
            </ul>
          ) : (
            <div className="mt-3 flex items-center gap-4 rounded-2xl border border-dashed border-line-strong p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                <Search aria-hidden className="h-4.5 w-4.5" />
              </span>
              <p className="min-w-0 flex-1 text-sm text-muted">None loaded yet. A search on Explore pulls in open issues from these repos, sorted by your level.</p>
              <Link to="/explore" className={buttonClass('secondary', 'sm', 'shrink-0')}>
                Search
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
