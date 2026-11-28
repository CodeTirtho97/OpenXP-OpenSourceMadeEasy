import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Check, Swords } from 'lucide-react'
import { updateMe } from '../api/account'
import type { Me } from '../types/user'
import ProgressBar from './ui/ProgressBar'

const STEPS = [
  { key: 'languages', title: 'Pick your languages', to: '/settings' },
  { key: 'searched', title: 'Run your first search', to: '/explore' },
  { key: 'claimed', title: 'Claim or save a starter issue', to: '/explore' },
] as const

/** First-run checklist (plan §13.7), styled as the first quest. Shown until done or dismissed. */
export default function Welcome({ me }: { me: Me }) {
  const queryClient = useQueryClient()
  const dismiss = useMutation({ mutationFn: () => updateMe({ onboardingDismissed: true }), onSuccess: (user) => queryClient.setQueryData(['me'], { user }) })
  const o = me.onboarding
  if (!o || o.done || o.dismissed) return null
  const next = STEPS.find((s) => !o[s.key])
  const doneCount = STEPS.filter((s) => o[s.key]).length

  return (
    <section aria-labelledby="welcome-title" className="relative overflow-hidden rounded-2xl border border-accent/40 bg-accent-soft p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg">
            <Swords aria-hidden className="h-5 w-5" />
          </span>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">Quest 0 · Tutorial</p>
            <h2 id="welcome-title" className="text-lg font-bold">
              Welcome to OpenXP! Three steps to get going
            </h2>
          </div>
        </div>
        <button type="button" onClick={() => dismiss.mutate()} className="rounded-md px-2 py-1 text-sm text-muted hover:bg-surface hover:text-fg">
          Hide
        </button>
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-3">
        {STEPS.map((s, i) => {
          const done = o[s.key]
          const isNext = next?.key === s.key
          return (
            <li key={s.key} className={`flex items-center gap-2.5 rounded-xl border bg-surface p-3 text-sm ${isNext ? 'border-accent shadow-[0_0_0_3px_var(--accent-soft)]' : 'border-line'}`}>
              <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-xs font-bold ${done ? 'animate-pop bg-success text-white' : isNext ? 'bg-accent text-accent-fg' : 'border border-line-strong text-muted'}`}>
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
              </span>
              {done ? (
                <span className="text-muted line-through">{s.title}</span>
              ) : (
                <Link to={s.to} className={`hover:text-accent hover:underline ${isNext ? 'font-semibold' : ''}`}>
                  {s.title}
                </Link>
              )}
              <span className="sr-only">{done ? '(done)' : '(to do)'}</span>
            </li>
          )
        })}
      </ol>
      <div className="mt-4 flex items-center gap-3">
        <div className="flex-1">
          <ProgressBar value={doneCount} max={STEPS.length} label="Tutorial progress" size="sm" />
        </div>
        <span className="font-mono text-xs text-muted">
          {doneCount}/{STEPS.length}
        </span>
      </div>
    </section>
  )
}
