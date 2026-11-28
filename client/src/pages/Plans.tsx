import { type ComponentType, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import FaqItem from '../components/ui/FaqItem'
import { Link } from 'react-router'
import {
  ArrowRight,
  Bookmark,
  CalendarSync,
  Check,
  Crown,
  GitPullRequest,
  Infinity as InfinityIcon,
  Languages,
  Minus,
  Radar,
  Scale,
  Sparkles,
  Target,
  type LucideProps,
} from 'lucide-react'
import { fetchPlans } from '../api/scoring'
import { useMe } from '../hooks/useMe'
import type { PlanLimits } from '../types/user'
import { buttonClass } from '../components/ui/buttonClass'
import GitHubMark from '../components/ui/GitHubMark'
import RequestPro from '../components/plans/RequestPro'
import { cx } from '../utils/cx'

type Row = { icon: ComponentType<LucideProps>; label: string; hint: string; value: (l: PlanLimits) => ReactNode }

const count = (n: number | null, unit = '') => (n === null ? 'Unlimited' : n === 0 ? null : `${n.toLocaleString()}${unit}`)

const ROWS: Row[] = [
  { icon: Radar, label: 'Fresh GitHub searches', hint: 'per day; cached results are free', value: (l) => count(l.freshFetchesPerDay) },
  { icon: Languages, label: 'Languages per search', hint: 'search several stacks at once', value: (l) => count(l.maxLanguagesPerSearch) },
  { icon: Target, label: 'Issues in progress', hint: 'claimed at the same time', value: (l) => count(l.maxActiveClaims) },
  { icon: Bookmark, label: 'Saved filter presets', hint: 'one click back to your favourite searches', value: (l) => count(l.maxSavedPresets) },
  { icon: GitPullRequest, label: 'PR syncs', hint: 'per day, on top of the automatic sync at sign-in', value: (l) => count(l.prSyncsPerDay) },
  { icon: CalendarSync, label: 'GSoC meter refreshes', hint: 'per day', value: (l) => count(l.gsocRefreshesPerDay) },
]

const BOTH = ['The same XP and levels', 'Explore with repo health and competition checks', 'Tracker for claims and PRs', 'Heatmap, streaks and weekly goal', 'The Wiki: guides, programs and message templates', 'Read-only GitHub access']

const FAQ: { icon: ComponentType<LucideProps>; q: string; a: ReactNode }[] = [
  { icon: Scale, q: 'Does Pro earn more XP?', a: 'No. Scoring is identical on every plan. Pro raises limits on searching and tracking, never on points.' },
  { icon: Radar, q: 'What counts as a fresh search?', a: 'Only a search that fetches new data from GitHub. Opening a search that was run recently uses the cache and is free.' },
  { icon: CalendarSync, q: 'When do daily limits reset?', a: 'At 00:00 UTC. When you hit one, everything you already loaded stays available.' },
  { icon: Crown, q: 'How do I get Pro?', a: 'Pro is in early access while it’s in beta, and the admin adds testers by hand. When requests are open, use “Request early access” on the Pro card. It will open to everyone later.' },
]

function Value({ v }: { v: ReactNode }) {
  if (v === null || v === undefined) return <Minus aria-label="Not included" className="h-4 w-4 text-muted/60" />
  if (v === 'Unlimited')
    return (
      <span className="inline-flex items-center gap-1 font-mono font-bold text-accent">
        <InfinityIcon aria-hidden className="h-4 w-4" /> Unlimited
      </span>
    )
  return <span className="font-mono font-bold">{v}</span>
}

/** Public plans page: what Free and Pro include, with live limits from plans.json. */
export default function Plans() {
  const { me } = useMe()
  const { data, error } = useQuery({ queryKey: ['plans-config'], queryFn: fetchPlans, staleTime: Infinity })
  const current = me ? (me.plan === 'admin' ? null : me.plan) : null

  return (
    <div className="space-y-20">
      <header className="mx-auto max-w-3xl text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// plans</p>
        <h1 className="mt-2 text-5xl font-bold tracking-tight">
          Free to start. <span className="block">
            <span className="text-xp">Pro</span> when you need more.
          </span>
        </h1>
        <p className="mt-4 text-lg text-muted">Everyone earns XP the same way. Pro is for people who contribute every day and want more searches and more issues in progress at once.</p>
        <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
          <Scale aria-hidden className="h-3.5 w-3.5 text-accent" /> Same rules for everyone: no pay-to-win
        </p>
      </header>

      {error && (
        <p role="alert" className="text-center text-danger">
          Couldn't load the plans. Is the server running?
        </p>
      )}

      {data && (
        <section aria-label="Compare plans" className="mx-auto grid max-w-5xl gap-6 md:grid-cols-2">
          {(['free', 'pro'] as const).map((plan) => {
            const pro = plan === 'pro'
            const limits = data[plan]
            return (
              <article
                key={plan}
                aria-labelledby={`plan-${plan}`}
                // Pro is still in beta: a quieter, dashed card instead of a glowing one
                className={cx('relative flex flex-col overflow-hidden rounded-3xl border p-7', pro ? 'border-dashed border-xp/50 bg-surface/60' : 'border-line bg-surface')}
              >
                <div className="flex items-center gap-3">
                  <span className={cx('grid h-11 w-11 place-items-center rounded-xl', pro ? 'bg-xp-soft text-xp' : 'bg-accent-soft text-accent')}>
                    {pro ? <Crown aria-hidden className="h-5 w-5" /> : <Sparkles aria-hidden className="h-5 w-5" />}
                  </span>
                  <div>
                    <h2 id={`plan-${plan}`} className="flex flex-wrap items-center gap-2 text-2xl font-bold">
                      {pro ? 'Pro' : 'Free'}
                      {pro && <span className="rounded-md border border-xp/50 bg-xp-soft px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider whitespace-pre text-xp uppercase">Early access | Beta</span>}
                    </h2>
                    <p className="text-sm text-muted">{pro ? 'For daily contributors and GSoC hopefuls' : 'Everything you need to get started'}</p>
                  </div>
                  {current === plan && <span className="ml-auto rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-fg">Your plan</span>}
                </div>

                <p className="mt-6 flex items-baseline gap-2">
                  <span className={cx('font-mono text-4xl font-bold', pro && 'text-muted')}>{pro ? 'Invite-only' : '$0'}</span>
                  {!pro && <span className="text-sm text-muted">no card, no trial</span>}
                </p>
                {/* Both cards have the same lines in the same places, so their rows line up */}
                <p className="mt-2 truncate text-sm text-muted">{pro ? 'Open to a few testers now. Everyone later.' : 'Sign in and start right away.'}</p>

                <p className="mt-6 font-mono text-[10px] tracking-[0.14em] text-muted uppercase">{pro ? 'Planned limits | may change in beta' : 'Your limits | from day one'}</p>
                <ul className={cx('mt-2 flex-1 divide-y divide-line', pro && 'opacity-80')}>
                  {ROWS.map((r) => {
                    const v = r.value(limits)
                    const better = pro && String(v) !== String(r.value(data.free))
                    return (
                      <li key={r.label} className="flex items-center gap-3 py-3">
                        <r.icon aria-hidden className={cx('h-4 w-4 shrink-0', better ? 'text-xp' : 'text-muted')} />
                        <span className="flex-1">
                          <span className="block text-sm">{r.label}</span>
                          <span className="block text-xs text-muted">{r.hint}</span>
                        </span>
                        <Value v={v} />
                      </li>
                    )
                  })}
                </ul>

                <div className="mt-6">
                  {pro ? (
                    me && me.plan !== 'free' ? (
                      <p className="rounded-xl border border-xp/50 bg-xp-soft px-4 py-3 text-sm font-semibold text-xp">You already have Pro. Enjoy the higher limits.</p>
                    ) : (
                      <RequestPro email={data.requestEmail} login={me?.login} plan={me?.plan ?? null} />
                    )
                  ) : me ? (
                    <Link to="/explore" className={buttonClass('secondary', 'lg', 'w-full')}>
                      Find your next issue
                    </Link>
                  ) : (
                    <Link to="/login" className={buttonClass('primary', 'lg', 'w-full')}>
                      <GitHubMark className="h-4 w-4" /> Start free with GitHub
                    </Link>
                  )}
                </div>
              </article>
            )
          })}
        </section>
      )}

      {/* Included in both */}
      <section aria-labelledby="both-title" className="mx-auto max-w-5xl">
        <h2 id="both-title" className="text-center text-2xl font-bold">
          Included in both
        </h2>
        <ul className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {BOTH.map((b) => (
            <li key={b} className="flex items-center gap-2 text-sm">
              <Check aria-hidden className="h-4 w-4 shrink-0 text-success" />
              {b}
            </li>
          ))}
        </ul>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-title" className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_2fr]">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// faq</p>
          <h2 id="faq-title" className="mt-2 text-3xl font-bold tracking-tight">
            Questions
          </h2>
          <p className="mt-2 text-muted">The short answers about plans and limits.</p>
          <Link to="/how-it-works" className="group mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
            How XP is earned
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
        <div className="space-y-3">
          {FAQ.map((f) => (
            <FaqItem key={f.q} {...f} />
          ))}
        </div>
      </section>
    </div>
  )
}
