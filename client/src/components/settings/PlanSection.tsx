import { useEffect, useState, type ComponentType } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowRight, Bookmark, CalendarSync, Check, Crown, FileText, GitPullRequest, Infinity as InfinityIcon, Languages, Radar, Target, Timer, type LucideProps } from 'lucide-react'
import { fetchPlans } from '../../api/scoring'
import { usePlan } from '../../hooks/useMe'
import type { Me, PlanInfo, PlanLimits } from '../../types/user'
import { cx } from '../../utils/cx'
import PlanBadge from '../PlanBadge'
import RequestPro from '../plans/RequestPro'
import { buttonClass } from '../ui/buttonClass'
import Section, { type SectionMeta } from './Section'

type Meter = { key: keyof PlanLimits; usage: keyof PlanInfo['usage']; label: string; icon: ComponentType<LucideProps> }
const METERS: Meter[] = [
  { key: 'freshFetchesPerDay', usage: 'freshFetches', label: 'Fresh GitHub searches', icon: Radar },
  { key: 'prSyncsPerDay', usage: 'prSyncs', label: 'PR syncs', icon: GitPullRequest },
  { key: 'gsocRefreshesPerDay', usage: 'gsocRefreshes', label: 'GSoC meter refreshes', icon: CalendarSync },
]
const LIMITS: { key: keyof PlanLimits; label: string; icon: ComponentType<LucideProps> }[] = [
  { key: 'maxLanguagesPerSearch', label: 'Languages per search', icon: Languages },
  { key: 'maxActiveClaims', label: 'Issues in progress', icon: Target },
  { key: 'maxSavedPresets', label: 'Saved filters', icon: Bookmark },
]

/** "4 h 12 min" until the next 00:00 UTC, ticking each minute. */
function useCountdown(iso: string | undefined) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])
  if (!iso) return ''
  const min = Math.max(0, Math.round((Date.parse(iso) - now) / 60_000))
  const h = Math.floor(min / 60)
  return h ? `${h} h ${min % 60} min` : `${min} min`
}

/** One daily allowance: what's left today as a bar that empties as you use it. */
function UsageMeter({ m, plan }: { m: Meter; plan: PlanInfo }) {
  const limit = plan.limits[m.key] as number | null
  const used = plan.usage[m.usage]
  const left = limit === null ? null : Math.max(0, limit - used)
  const pct = limit === null ? 100 : limit === 0 ? 0 : (left! / limit) * 100
  const low = left !== null && limit! > 0 && left / limit! <= 0.2
  return (
    <li className="rounded-2xl border border-line bg-bg/50 p-4">
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <m.icon aria-hidden className="h-3.5 w-3.5" />
        {m.label} per day
      </p>
      <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
        {limit === null ? (
          <span className="inline-flex items-center gap-1 text-accent">
            <InfinityIcon aria-hidden className="h-6 w-6" /> Unlimited
          </span>
        ) : (
          <>
            {left}
            <span className="text-sm font-normal text-muted"> / {limit} left</span>
          </>
        )}
      </p>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line"
        role="progressbar"
        aria-label={`${m.label} left today`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
      >
        <div className={cx('h-full origin-left animate-bar-fill rounded-full', low ? 'bg-warn' : 'bg-accent')} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] text-muted">{limit === null ? 'No daily limit' : `${used} used today`}</p>
    </li>
  )
}

const show = (n: number | null) => (n === null ? 'Unlimited' : n === 0 ? 'Not included' : String(n))

const UPSELL: { key: keyof PlanLimits; label: string; icon: ComponentType<LucideProps> }[] = [
  { key: 'freshFetchesPerDay', label: 'Fresh searches a day', icon: Radar },
  { key: 'maxLanguagesPerSearch', label: 'Languages per search', icon: Languages },
  { key: 'maxActiveClaims', label: 'Issues in progress', icon: Target },
  { key: 'maxSavedPresets', label: 'Saved filters', icon: Bookmark },
  { key: 'prSyncsPerDay', label: 'PR syncs a day', icon: GitPullRequest },
  { key: 'gsocRefreshesPerDay', label: 'GSoC meter refreshes', icon: CalendarSync },
]
const val = (n: number | null) => (n === null ? '∞' : n === 0 ? 'none' : String(n))

/** For Free players: what Pro adds, limit by limit (live from plans.json), with the way to the Plans page and the early-access request. */
function ProUpsell({ free, pro, email, login }: { free: PlanLimits; pro: PlanLimits; email: string | null; login: string }) {
  const rows = UPSELL.filter((r) => free[r.key] !== pro[r.key])
  const latex = !free.resumeFormats.includes('tex') && pro.resumeFormats.includes('tex')
  return (
    <div className="relative mt-5 overflow-hidden rounded-2xl border border-xp/50 bg-surface p-5" data-testid="pro-upsell">
      <div aria-hidden className="absolute -top-20 -right-16 h-52 w-52 rounded-full bg-xp/15 blur-3xl" />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] text-xp uppercase">
            <Crown aria-hidden className="h-3.5 w-3.5" /> Pro | early access
          </p>
          <h3 className="mt-1 text-lg font-bold">What Pro adds for you</h3>
          <p className="text-sm text-muted">Higher limits for daily contributors. The same XP rules as everyone: no pay-to-win.</p>
        </div>
        <Link to="/plans" className={buttonClass('secondary', 'sm', 'group shrink-0')}>
          See everything Pro includes
          <ArrowRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
      <ul className="relative mt-4 grid gap-2 sm:grid-cols-2">
        {rows.map((r, i) => (
          <li key={r.key} className="flex animate-fade-up items-center gap-3 rounded-xl border border-line bg-bg/50 px-3 py-2.5 text-sm" style={{ animationDelay: `${i * 60}ms` }}>
            <r.icon aria-hidden className="h-4 w-4 shrink-0 text-xp" />
            <span className="flex-1">{r.label}</span>
            <span className="flex items-center gap-1.5 font-mono font-semibold tabular-nums">
              <span className="text-muted line-through decoration-muted/50">{val(free[r.key] as number | null)}</span>
              <ArrowRight aria-hidden className="h-3 w-3 text-muted" />
              <span className="text-xp">{val(pro[r.key] as number | null)}</span>
              <span className="sr-only"> on Pro</span>
            </span>
          </li>
        ))}
        {latex && (
          <li className="flex animate-fade-up items-center gap-3 rounded-xl border border-line bg-bg/50 px-3 py-2.5 text-sm">
            <FileText aria-hidden className="h-4 w-4 shrink-0 text-xp" />
            <span className="flex-1">Resume export in LaTeX</span>
            <Check aria-hidden className="h-4 w-4 text-xp" />
          </li>
        )}
      </ul>
      <div className="relative mt-4">
        <RequestPro email={email} login={login} plan="free" />
      </div>
    </div>
  )
}

/** Your plan, today's usage with a reset countdown, the other limits, and how to get Pro. */
export default function PlanSection({ me, meta, n }: { me: Me; meta: SectionMeta; n: number }) {
  const { data: plan } = usePlan()
  const { data: plans } = useQuery({ queryKey: ['plans-config'], queryFn: fetchPlans, staleTime: Infinity, retry: false })
  const countdown = useCountdown(plan?.resetsAt)

  return (
    <Section
      meta={meta}
      n={n}
      help={
        <>
          Daily allowances refill at <strong>00:00 UTC</strong>. Only work that fetches new data from GitHub counts: opening results that were already fetched is free. Plans never
          change how much <strong>XP</strong> you earn.
        </>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm">
          You're on <PlanBadge plan={me.plan} />
          {me.planExpiresAt && me.plan === 'pro' && <span className="text-muted">until {new Date(me.planExpiresAt).toLocaleDateString()}</span>}
        </p>
        {plan && (
          <p className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 font-mono text-xs text-muted">
            <Timer aria-hidden className="h-3.5 w-3.5 text-accent" />
            Refills in <span className="font-semibold text-fg">{countdown}</span>
          </p>
        )}
      </div>

      {plan ? (
        <>
          <ul className="mt-4 grid gap-3 sm:grid-cols-3">
            {METERS.map((m) => (
              <UsageMeter key={m.key} m={m} plan={plan} />
            ))}
          </ul>
          <ul className="mt-4 divide-y divide-line rounded-2xl border border-line">
            {LIMITS.map((l) => (
              <li key={l.key} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <l.icon aria-hidden className="h-4 w-4 text-muted" />
                <span className="flex-1">{l.label}</span>
                <span className={cx('font-mono font-semibold', plan.limits[l.key] === 0 && 'text-muted')}>{show(plan.limits[l.key] as number | null)}</span>
              </li>
            ))}
            <li className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <FileText aria-hidden className="h-4 w-4 text-muted" />
              <span className="flex-1">Resume export</span>
              <span className="font-mono font-semibold">{plan.limits.resumeFormats.map((f) => (f === 'md' ? 'Markdown' : 'LaTeX')).join(', ')}</span>
            </li>
          </ul>
        </>
      ) : (
        <p className="mt-4 font-mono text-sm text-muted">Loading your plan…</p>
      )}

      {me.plan === 'free' && plans && <ProUpsell free={plans.free} pro={plans.pro} email={plans.requestEmail} login={me.login} />}
    </Section>
  )
}
