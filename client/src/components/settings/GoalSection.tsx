import { useState, type ComponentType } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Coffee, Flame, Footprints, GitMerge, Minus, Moon, Plus, type LucideProps } from 'lucide-react'
import { updateMe } from '../../api/account'
import type { Me } from '../../types/user'
import { cx } from '../../utils/cx'
import { SaveState } from './autosave'
import { useAutosave } from './useAutosave'
import Section, { type SectionMeta } from './Section'
import { radioKeys, radioTabIndex } from '../../hooks/radioGroup'

const PRESETS: { goal: number; name: string; blurb: string; icon: ComponentType<LucideProps> }[] = [
  { goal: 0, name: 'Off', blurb: 'No weekly quest', icon: Moon },
  { goal: 1, name: 'Casual', blurb: '1 merge a week', icon: Coffee },
  { goal: 3, name: 'Steady', blurb: '3 merges a week', icon: Footprints },
  { goal: 5, name: 'Grinder', blurb: '5 merges a week', icon: Flame },
]
const GOALS = PRESETS.map((p) => p.goal)
const MAX = 20
const PREVIEW = 7 // slots shown in the preview before "+N"

/** The weekly goal: presets, a stepper, and a preview of the Dashboard's quest slots. */
export default function GoalSection({ me, meta, n }: { me: Me; meta: SectionMeta; n: number }) {
  const queryClient = useQueryClient()
  const [goal, setGoal] = useState(me.weeklyGoal)
  const save = useMutation({ mutationFn: (weeklyGoal: number) => updateMe({ weeklyGoal }), onSuccess: (user) => queryClient.setQueryData(['me'], { user }) })
  const { status, retry } = useAutosave(goal, (v) => save.mutateAsync(v))
  const set = (v: number) => setGoal(Math.max(0, Math.min(MAX, Math.round(v) || 0)))

  return (
    <Section
      meta={meta}
      n={n}
      status={<SaveState status={status} retry={retry} />}
      help={
        <>
          Sets the <strong>weekly quest</strong> on your Dashboard: how many pull requests you aim to get merged each week (Monday to Sunday, UTC). It's only a target: it never
          changes your XP. <strong>Off</strong> hides the quest.
        </>
      }
    >
      <div role="radiogroup" aria-label="Weekly goal presets" onKeyDown={radioKeys(GOALS, goal, set)} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {PRESETS.map((p) => {
          const on = goal === p.goal
          return (
            <button
              key={p.goal}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={radioTabIndex(GOALS, goal, p.goal)}
              onClick={() => set(p.goal)}
              className={cx(
                'group flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5',
                on ? 'border-accent bg-accent-soft shadow-[0_0_20px_-10px_var(--accent)]' : 'border-line hover:border-line-strong',
              )}
            >
              <p.icon aria-hidden className={cx('h-5 w-5 transition-transform duration-300 group-hover:-rotate-12', on ? 'text-accent' : 'text-muted')} />
              <span className={cx('mt-1 font-semibold', on && 'text-accent')}>{p.name}</span>
              <span className="text-xs text-muted">{p.blurb}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-2xl border border-line bg-bg/50 p-4">
        <div className="flex items-center gap-2">
          <button type="button" aria-label="One fewer" onClick={() => set(goal - 1)} disabled={goal <= 0} className="grid h-9 w-9 place-items-center rounded-lg border border-line-strong transition-colors hover:border-accent hover:text-accent disabled:opacity-30">
            <Minus aria-hidden className="h-4 w-4" />
          </button>
          <label className="flex flex-col items-center">
            <span className="sr-only">Weekly goal (merged PRs per week)</span>
            <input
              type="number"
              min={0}
              max={MAX}
              value={goal}
              onChange={(e) => set(Number(e.target.value))}
              className="w-16 rounded-lg border border-transparent bg-transparent text-center font-mono text-3xl font-bold tabular-nums focus:border-accent focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
            />
          </label>
          <button type="button" aria-label="One more" onClick={() => set(goal + 1)} disabled={goal >= MAX} className="grid h-9 w-9 place-items-center rounded-lg border border-line-strong transition-colors hover:border-accent hover:text-accent disabled:opacity-30">
            <Plus aria-hidden className="h-4 w-4" />
          </button>
          <span className="ml-1 text-sm text-muted">merged PRs a week</span>
        </div>

        {/* What the Dashboard will show */}
        <div className="min-w-0">
          <p className="mb-1.5 font-mono text-[10px] tracking-[0.14em] text-muted uppercase">Preview on your Dashboard</p>
          {goal === 0 ? (
            <p className="text-sm text-muted">No weekly quest.</p>
          ) : (
            <div key={goal} className="flex flex-wrap items-center gap-1.5" aria-hidden>
              {Array.from({ length: Math.min(goal, PREVIEW) }, (_, i) => (
                <span
                  key={i}
                  className={cx('grid h-8 w-8 animate-pop place-items-center rounded-lg font-mono text-[11px] font-bold', i === 0 ? 'bg-success text-bg' : 'border-2 border-dashed border-line-strong text-muted')}
                  style={{ animationDelay: `${i * 50}ms` }}
                >
                  {i === 0 ? <GitMerge className="h-4 w-4" /> : i + 1}
                </span>
              ))}
              {goal > PREVIEW && <span className="font-mono text-xs text-muted">+{goal - PREVIEW}</span>}
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}
