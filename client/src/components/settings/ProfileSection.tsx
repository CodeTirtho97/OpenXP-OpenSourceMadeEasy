import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Check, Eye, Swords, Zap } from 'lucide-react'
import { updateMe } from '../../api/account'
import type { Me } from '../../types/user'
import PlanBadge from '../plans/PlanBadge'
import { buttonClass } from '../ui/buttonClass'
import LevelBadge from '../ui/LevelBadge'
import ProgressBar from '../ui/ProgressBar'
import Section, { type SectionMeta } from './Section'
import { useNow } from '../../hooks/useNow'

const DAY_MS = 86_400_000

/** Who you are here: read-only (it comes from GitHub at sign-in), plus the tutorial switch. */
export default function ProfileSection({ me, meta, n }: { me: Me; meta: SectionMeta; n: number }) {
  const queryClient = useQueryClient()
  const p = me.progress
  const [imgFailed, setImgFailed] = useState(!me.avatarUrl)
  const now = useNow()
  const days = Math.max(1, Math.round((now - Date.parse(me.createdAt)) / DAY_MS))
  const tutorial = useMutation({ mutationFn: (show: boolean) => updateMe({ onboardingDismissed: !show }), onSuccess: (user) => queryClient.setQueryData(['me'], { user }) })
  const o = me.onboarding

  return (
    <Section
      meta={meta}
      n={n}
      help={
        <>
          Your name and picture come from GitHub each time you sign in, so they can't be edited here. Change them on GitHub and they update at your next sign-in. Level and XP
          come only from merged pull requests.
        </>
      }
    >
      <div className="relative overflow-hidden rounded-2xl border border-line bg-bg/50 p-5">
        <div aria-hidden className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle at 0% 0%, var(--level-soft), transparent 45%), radial-gradient(circle at 100% 100%, var(--xp-soft), transparent 45%)' }} />
        <div className="relative flex flex-wrap items-center gap-5">
          {imgFailed ? (
            <span className="grid h-20 w-20 place-items-center rounded-2xl bg-accent-soft font-mono text-3xl font-bold text-accent uppercase">{me.login.slice(0, 1)}</span>
          ) : (
            <img src={me.avatarUrl} alt="" onError={() => setImgFailed(true)} className="h-20 w-20 rounded-2xl border border-line object-cover" />
          )}
          <div className="min-w-0 flex-1">
            <a href={`https://github.com/${me.login}`} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-1 font-mono text-lg font-bold hover:text-accent">
              @{me.login}
              <ArrowUpRight aria-hidden className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent" />
            </a>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              <PlanBadge plan={me.plan} />
              <span className="text-muted">
                Joined {new Date(me.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} | {days} {days === 1 ? 'day' : 'days'} in
              </span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <LevelBadge level={p.level} size="md" glow />
            <div>
              <p className="font-semibold text-level">
                L{p.level} {p.name}
              </p>
              <p className="flex items-center gap-1 font-mono text-sm font-bold text-xp">
                <Zap aria-hidden className="h-3.5 w-3.5 fill-current" />
                {me.totalPoints.toLocaleString()} XP
              </p>
            </div>
          </div>
        </div>
        <div className="relative mt-4">
          <ProgressBar value={p.nextLevel ? p.percent : 100} label="Progress to the next level" tone="level" size="sm" shimmer />
          <p className="mt-1.5 font-mono text-[11px] text-muted">{p.nextLevel ? `${p.pointsNeeded} XP to L${p.nextLevel} ${p.nextName}` : 'Top level reached'}</p>
        </div>
      </div>

      {/* The tutorial (Quest 0 on the Dashboard) */}
      {o && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-line-strong px-4 py-3">
          <p className="flex items-center gap-2.5 text-sm">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent-soft text-accent">
              <Swords aria-hidden className="h-4 w-4" />
            </span>
            <span>
              <span className="block font-semibold">Dashboard tutorial</span>
              <span className="block text-xs text-muted">
                {o.done ? 'All three steps done.' : o.dismissed ? 'Hidden. Bring it back any time.' : 'Showing on your Dashboard.'}
              </span>
            </span>
          </p>
          {o.done ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
              <Check aria-hidden className="h-4 w-4" /> Complete
            </span>
          ) : (
            <button type="button" onClick={() => tutorial.mutate(o.dismissed)} disabled={tutorial.isPending} className={buttonClass('secondary', 'sm')}>
              <Eye aria-hidden className="h-3.5 w-3.5" />
              {o.dismissed ? 'Show the tutorial again' : 'Hide the tutorial'}
            </button>
          )}
        </div>
      )}
    </Section>
  )
}
