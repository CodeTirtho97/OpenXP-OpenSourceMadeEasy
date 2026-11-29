import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowRight, Check, Swords, X } from 'lucide-react'
import { updateMe } from '../../api/account'
import type { Me } from '../../types/user'
import { cx } from '../../utils/cx'

const STEPS = [
  { key: 'languages', title: 'Pick your languages', to: '/settings', hint: 'So matches fit your stack' },
  { key: 'searched', title: 'Run your first search', to: '/explore', hint: 'Live issues sorted by level' },
  { key: 'claimed', title: 'Claim or save a starter issue', to: '/explore', hint: 'Locks in its XP for you' },
] as const

/**
 * First-run checklist (plan §13.7), styled as the tutorial quest: three nodes on a track that fills as steps are done.
 * Steps tick off live as they're completed on other pages. Shown until done or dismissed.
 */
export default function Welcome({ me }: { me: Me }) {
  const queryClient = useQueryClient()
  const dismiss = useMutation({ mutationFn: () => updateMe({ onboardingDismissed: true }), onSuccess: (user) => queryClient.setQueryData(['me'], { user }) })
  const o = me.onboarding
  if (!o || o.done || o.dismissed) return null
  const next = STEPS.find((s) => !o[s.key])
  const doneCount = STEPS.filter((s) => o[s.key]).length

  return (
    <section aria-labelledby="welcome-title" className="relative overflow-hidden rounded-3xl border border-accent/40 bg-accent-soft p-6 sm:p-7">
      <div aria-hidden className="absolute -top-24 -right-20 h-64 w-64 rounded-full bg-accent/15 blur-3xl" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg shadow-[0_3px_0_0_color-mix(in_oklab,var(--accent)_55%,black)]">
            <Swords aria-hidden className="h-5 w-5" />
          </span>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
              Quest 0 | Tutorial | {doneCount}/{STEPS.length} done
            </p>
            <h2 id="welcome-title" className="text-xl font-bold tracking-tight">
              Welcome to OpenXP! Three steps to get going
            </h2>
          </div>
        </div>
        <button type="button" onClick={() => dismiss.mutate()} disabled={dismiss.isPending} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted hover:bg-surface hover:text-fg">
          <X aria-hidden className="h-3.5 w-3.5" />
          Hide
        </button>
      </div>

      <ol className="relative mt-6 grid gap-3 md:grid-cols-3">
        {/* The track behind the steps, filled up to the next one */}
        <span aria-hidden className="absolute top-1/2 right-[16%] left-[16%] hidden h-0.5 -translate-y-1/2 bg-line-strong/60 md:block" />
        <span aria-hidden className="absolute top-1/2 left-[16%] hidden h-0.5 origin-left -translate-y-1/2 animate-bar-fill bg-success transition-[width] duration-700 md:block" style={{ width: `${(Math.min(doneCount, STEPS.length - 1) / (STEPS.length - 1)) * 68}%` }} />
        {STEPS.map((s, i) => {
          const done = o[s.key]
          const isNext = next?.key === s.key
          return (
            <li
              key={s.key}
              className={cx(
                'group relative flex items-center gap-3 rounded-2xl border bg-surface p-3.5 text-sm transition-all duration-200',
                isNext ? 'border-accent shadow-[0_0_0_4px_var(--accent-soft)] hover:-translate-y-0.5' : 'border-line',
              )}
            >
              <span className="relative grid h-8 w-8 shrink-0 place-items-center">
                {isNext && <span aria-hidden className="absolute inset-0 animate-pulse-ring rounded-lg bg-accent/40" />}
                <span
                  aria-hidden
                  className={cx(
                    'relative grid h-8 w-8 place-items-center rounded-lg font-mono text-xs font-bold',
                    done ? 'animate-pop bg-success text-bg' : isNext ? 'bg-accent text-accent-fg' : 'border border-line-strong text-muted',
                  )}
                >
                  {done ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                {done ? (
                  <span className="text-muted line-through">{s.title}</span>
                ) : (
                  <Link to={s.to} className={cx('hover:text-accent hover:underline', isNext && 'font-semibold')}>
                    {s.title}
                  </Link>
                )}
                <span className="block text-xs text-muted">{s.hint}</span>
                <span className="sr-only">{done ? '(done)' : '(to do)'}</span>
              </span>
              {isNext && <ArrowRight aria-hidden className="h-4 w-4 shrink-0 animate-nudge text-accent" />}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
