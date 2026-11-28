import { Check, ChevronDown, ChevronRight, GitMerge, Lock, LockOpen, MousePointer2, TrendingUp, Trophy, Zap } from 'lucide-react'
import { useLoopStep } from '../../hooks/useLoopStep'
import TierBadge from '../TierBadge'
import Reveal from '../ui/Reveal'
import { cx } from '../../utils/cx'

const IDEAS = [
  {
    icon: GitMerge,
    tone: 'bg-success text-bg shadow-[0_8px_24px_-8px_var(--success)]',
    title: 'Get a PR merged',
    text: 'Pick an issue, open a pull request, and when a maintainer merges it, you earn XP. A closed PR costs nothing, so trying is free.',
  },
  {
    icon: TrendingUp,
    tone: 'bg-accent text-accent-fg shadow-[0_8px_24px_-8px_var(--accent)]',
    title: 'Bigger challenge, bigger reward',
    text: "Harder issues and popular projects pay more. Easy ones still count, so start wherever you're comfortable.",
  },
  {
    icon: Trophy,
    tone: 'bg-xp text-bg shadow-[0_8px_24px_-8px_var(--xp)]',
    title: 'Level up',
    text: 'XP adds up to levels. Each level opens the next set of issues: a little harder, worth a little more.',
  },
]

/** A ">" that nudges onwards every two seconds. */
function Nudge({ className }: { className?: string }) {
  return <ChevronRight aria-hidden strokeWidth={3} className={cx('h-6 w-6 shrink-0 animate-nudge text-muted', className)} />
}

/** A connector between two steps that fills in when the step it leads to happens. */
function Track({ filled, gold = false }: { filled: boolean; gold?: boolean }) {
  return (
    <span className="relative hidden h-1 w-14 shrink-0 overflow-hidden rounded-full bg-line sm:block">
      <span className={cx('absolute inset-y-0 left-0 rounded-full transition-[width] duration-700 ease-out', gold ? 'bg-xp' : 'bg-accent')} style={{ width: filled ? '100%' : '0%' }} />
    </span>
  )
}

/** A numbered caption under each step. */
function Caption({ n, active, children }: { n: number; active: boolean; children: string }) {
  return (
    <span className={cx('mt-2.5 flex items-center gap-1.5 font-mono text-[11px] transition-colors duration-500', active ? 'text-fg' : 'text-muted/60')}>
      <span className={cx('grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold transition-colors duration-500', active ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted')}>{n}</span>
      {children}
    </span>
  )
}

/**
 * Issue → Claim → locked, played on a loop: the cursor glides onto Claim and clicks, the button turns into
 * "Claimed" and the cursor drifts away, then the lock snaps shut and the XP glows. (End state for reduced motion.)
 */
function ClaimFlow() {
  // 0 idle · 1 cursor arrives · 2 click · 3 lock snaps shut · 4 hold
  const { ref, step } = useLoopStep<HTMLDivElement>(4, 1000, 2600)
  const arrived = step === 1 || step === 2
  const claimed = step >= 2
  const locked = step >= 3

  return (
    <div ref={ref} className="mt-8" aria-hidden>
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:justify-center">
        {/* 1 · The issue, with its XP shown up front */}
        <div className="flex flex-col items-center">
          <div className={cx('w-60 rounded-xl border bg-bg/60 p-3 transition-colors duration-500', claimed ? 'border-accent/60' : 'border-line')}>
            <p className="truncate text-sm font-semibold">Fix flaky date test</p>
            <div className="mt-2 flex items-center gap-2">
              <span className="rounded bg-level-soft px-1.5 font-mono text-[11px] font-bold text-level">L2</span>
              <TierBadge tier="MEDIUM" />
              <span className="ml-auto inline-flex items-center gap-1 rounded-md bg-xp-soft px-1.5 py-0.5 font-mono text-xs font-bold text-xp">
                {locked ? <Lock className="h-3 w-3" /> : <Zap className="h-3 w-3 fill-current" />}
                40 XP
              </span>
            </div>
          </div>
          <Caption n={1} active>
            See the XP
          </Caption>
        </div>

        <ChevronDown strokeWidth={3} className="h-5 w-5 text-muted sm:hidden" />
        <span className="hidden h-[62px] items-center sm:flex">
          <Track filled={arrived || claimed} />
        </span>

        {/* 2 · Claim, with a cursor that glides in, clicks and drifts away */}
        <div className="flex flex-col items-center">
          <span className="relative flex h-[62px] items-center">
            <span
              className={cx(
                'relative inline-flex w-32 items-center justify-center gap-1.5 overflow-hidden rounded-lg py-2.5 text-sm font-semibold transition-all duration-200',
                claimed ? 'bg-success text-bg' : 'bg-accent text-accent-fg shadow-[0_3px_0_0_color-mix(in_oklab,var(--accent)_55%,black)]',
                step === 2 && 'translate-y-0.5 scale-95 shadow-none',
              )}
            >
              {step === 2 && <span key="ripple" className="absolute inset-0 animate-pulse-ring rounded-lg bg-white/50" />}
              {claimed ? (
                <span key="done" className="relative inline-flex animate-pop items-center gap-1.5">
                  <Check className="h-4 w-4" strokeWidth={3} /> Claimed
                </span>
              ) : (
                <span className="relative">Claim</span>
              )}
            </span>
            <MousePointer2
              className={cx(
                'absolute h-5 w-5 fill-fg text-bg drop-shadow transition-all ease-out',
                step === 0 && '-right-12 -bottom-6 opacity-0 duration-0',
                arrived && '-right-2 bottom-1 opacity-100 duration-700',
                step === 2 && 'scale-90',
                locked && '-right-14 -bottom-10 opacity-0 duration-700',
              )}
              strokeWidth={1.5}
            />
          </span>
          <Caption n={2} active={claimed}>
            Claim it
          </Caption>
        </div>

        <ChevronDown strokeWidth={3} className="h-5 w-5 text-muted sm:hidden" />
        <span className="hidden h-[62px] items-center sm:flex">
          <Track filled={locked} gold />
        </span>

        {/* 3 · The XP, open until the claim, then locked in */}
        <div className="flex flex-col items-center">
          <span className="flex h-[62px] items-center">
            <span
              key={locked ? 'locked' : 'open'}
              className={cx(
                'inline-flex w-48 items-center justify-center gap-2 rounded-lg border px-3.5 py-2.5 font-mono text-sm font-bold transition-colors duration-500',
                locked ? 'animate-glow-once border-xp bg-xp-soft text-xp' : 'border-dashed border-line-strong text-muted',
              )}
            >
              {locked ? <Lock className="h-4 w-4 animate-pop" /> : <LockOpen className="h-4 w-4" />}
              {locked ? '40 XP locked in' : '40 XP'}
            </span>
          </span>
          <Caption n={3} active={locked}>
            It's yours
          </Caption>
        </div>
      </div>
    </div>
  )
}


/** The whole scoring system in three plain sentences, plus the "no maths needed" promise, for first-timers. */
export default function ShortVersion() {
  return (
    <section aria-labelledby="short-title">
      <Reveal className="text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// the short version</p>
        <h2 id="short-title" className="mt-2 text-3xl font-bold tracking-tight">
          Three things to know. That's it.
        </h2>
      </Reveal>

      <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-4">
        {IDEAS.map((idea, i) => (
          <Reveal as="li" key={idea.title} delay={i * 120} className="relative flex flex-col items-center px-4 text-center">
            {i < IDEAS.length - 1 && (
              <span className="absolute top-6 -right-4 hidden md:block">
                <Nudge className={i === 1 ? '[animation-delay:0.3s]' : ''} />
              </span>
            )}
            <span className={cx('grid h-18 w-18 place-items-center rounded-2xl', idea.tone)}>
              <idea.icon aria-hidden className="h-9 w-9" strokeWidth={2.5} />
            </span>
            <h3 className="mt-5 text-lg font-bold">
              <span className="mr-1.5 font-mono text-sm text-muted">{i + 1}.</span>
              {idea.title}
            </h3>
            <p className="mt-2 max-w-xs text-sm text-muted">{idea.text}</p>
          </Reveal>
        ))}
      </ol>

      {/* No maths needed: issue → claim → locked */}
      <Reveal delay={300} className="mx-auto mt-14 max-w-3xl rounded-3xl border border-line bg-surface p-6 sm:p-8">
        <p className="text-center text-xl font-bold">No maths needed.</p>
        <p className="mt-1 text-center text-sm text-muted">Every issue shows its XP up front. Claim it, and that number won't change.</p>

        <ClaimFlow />
      </Reveal>
    </section>
  )
}
