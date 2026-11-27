import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { updateMe } from '../api/account'
import type { Me } from '../types/user'

const STEPS = [
  { key: 'languages', title: 'Pick your languages', to: '/settings' },
  { key: 'searched', title: 'Run your first search', to: '/explore' },
  { key: 'claimed', title: 'Claim or save a starter issue', to: '/explore' },
] as const

/** First-run checklist (plan §13.7), shown until it's done or dismissed. */
export default function Welcome({ me }: { me: Me }) {
  const queryClient = useQueryClient()
  const dismiss = useMutation({ mutationFn: () => updateMe({ onboardingDismissed: true }), onSuccess: (user) => queryClient.setQueryData(['me'], { user }) })
  const o = me.onboarding
  if (!o || o.done || o.dismissed) return null
  const next = STEPS.find((s) => !o[s.key])

  return (
    <section aria-labelledby="welcome-title" className="rounded-xl border-2 border-indigo-300 bg-indigo-50 p-5 dark:border-indigo-800 dark:bg-indigo-950/40">
      <div className="flex items-start justify-between gap-2">
        <h2 id="welcome-title" className="text-lg font-bold">
          Welcome to OpenXP! Three steps to get going
        </h2>
        <button type="button" onClick={() => dismiss.mutate()} className="text-sm text-slate-500 hover:underline">
          Hide
        </button>
      </div>
      <ol className="mt-3 space-y-2 text-sm">
        {STEPS.map((s, i) => (
          <li key={s.key} className="flex items-center gap-2">
            <span aria-hidden className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${o[s.key] ? 'bg-emerald-600 text-white' : 'border border-slate-400'}`}>
              {o[s.key] ? '✓' : i + 1}
            </span>
            {o[s.key] ? (
              <span className="text-slate-500 line-through">{s.title}</span>
            ) : (
              <Link to={s.to} className={`hover:underline ${next?.key === s.key ? 'font-semibold text-indigo-700 dark:text-indigo-300' : ''}`}>
                {s.title}
              </Link>
            )}
            <span className="sr-only">{o[s.key] ? '(done)' : '(to do)'}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
