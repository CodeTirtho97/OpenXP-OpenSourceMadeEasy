import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { ArrowUpRight, Eye, KeyRound, Laptop, LogOut, ShieldCheck, Smartphone } from 'lucide-react'
import { fetchOtherSessions, logout, signOutOtherSessions } from '../../api/account'
import type { Me } from '../../types/user'
import { announceChange } from '../../utils/liveSync'
import { ago, plural } from '../../utils/format'
import GitHubMark from '../ui/GitHubMark'
import { buttonClass } from '../ui/buttonClass'
import Section, { type SectionMeta } from './Section'

/** The GitHub connection, where you're signed in, and signing out. */
export default function SecuritySection({ me, meta, n }: { me: Me; meta: SectionMeta; n: number }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: fetchOtherSessions })
  const others = sessions.data?.others ?? 0
  const [confirming, setConfirming] = useState(false)
  const endOthers = useMutation({
    mutationFn: signOutOtherSessions,
    onSuccess: () => {
      setConfirming(false)
      queryClient.setQueryData(['sessions'], { others: 0 })
    },
  })

  async function signOut() {
    await logout().catch(() => undefined)
    queryClient.clear()
    announceChange()
    navigate('/')
  }

  return (
    <Section
      meta={meta}
      n={n}
      help={
        <>
          OpenXP signs you in with GitHub and can only <strong>read</strong> your public profile and contributions. It never posts, stars or comments for you. Revoking access on
          GitHub signs you out here too. <strong>Sign out on other devices</strong> ends every other session, e.g. a browser you forgot to sign out of.
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-2">
        {/* The GitHub connection */}
        <div className="rounded-2xl border border-line bg-bg/50 p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface">
              <GitHubMark className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">GitHub</p>
              <p className="truncate font-mono text-xs text-muted">@{me.login}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success">
              <span className="h-1.5 w-1.5 rounded-full bg-success shadow-[0_0_6px_var(--success)]" /> Connected
            </span>
          </div>
          <ul className="mt-4 space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <Eye aria-hidden className="h-4 w-4 text-accent" /> Read-only: public profile and contributions
            </li>
            <li className="flex items-center gap-2">
              <KeyRound aria-hidden className="h-4 w-4 text-accent" /> Token stored encrypted (AES-256-GCM)
            </li>
            <li className="flex items-center gap-2 text-muted">
              <ShieldCheck aria-hidden className="h-4 w-4 text-success" /> Last sign-in {me.lastLoginAt ? ago(me.lastLoginAt) : 'unknown'}
            </li>
          </ul>
          <a href="https://github.com/settings/applications" target="_blank" rel="noreferrer" className="group mt-4 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
            Review or revoke access on GitHub
            <ArrowUpRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </a>
        </div>

        {/* Where you're signed in */}
        <div className="flex flex-col rounded-2xl border border-line bg-bg/50 p-4">
          <p className="font-semibold">Where you're signed in</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <Laptop aria-hidden className="h-4 w-4 text-accent" /> This browser
              <span className="rounded-full bg-accent-soft px-2 py-px text-[10px] font-bold text-accent uppercase">you're here</span>
            </li>
            <li className="flex items-center gap-2 text-muted">
              <Smartphone aria-hidden className="h-4 w-4" />
              {sessions.isPending ? 'Checking…' : others ? `${plural(others, 'other device')} or browser${others === 1 ? '' : 's'}` : 'No other devices'}
            </li>
          </ul>
          <div className="mt-auto flex flex-wrap gap-2 pt-4">
            {others > 0 &&
              (confirming ? (
                <span className="flex flex-wrap items-center gap-2 animate-fade-up">
                  <span className="text-xs text-muted">Sign out {plural(others, 'other session')}?</span>
                  <button type="button" onClick={() => endOthers.mutate()} disabled={endOthers.isPending} className={buttonClass('danger', 'sm')}>
                    {endOthers.isPending ? 'Signing out…' : 'Yes, sign them out'}
                  </button>
                  <button type="button" onClick={() => setConfirming(false)} className={buttonClass('ghost', 'sm')}>
                    Cancel
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirming(true)} className={buttonClass('secondary', 'sm')}>
                  Sign out on other devices
                </button>
              ))}
            {endOthers.isSuccess && <span className="animate-fade-up text-xs font-semibold text-success">Done: {plural(endOthers.data.ended, 'session')} ended.</span>}
            <button type="button" onClick={signOut} className={buttonClass('secondary', 'sm', 'group')}>
              <LogOut aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              Sign out here
            </button>
          </div>
        </div>
      </div>
    </Section>
  )
}
