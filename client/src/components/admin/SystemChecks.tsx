import { Activity, Cpu, Database, GitPullRequest, Radar, Settings2, type LucideProps } from 'lucide-react'
import GitHubMark from '../ui/GitHubMark'
import type { ComponentType, CSSProperties } from 'react'
import type { SystemCheck } from '../../types/admin'
import { cx } from '../../utils/cx'
import { StatusLight } from './status'
import { STATUS } from './statusFormat'

const ICON: Record<string, ComponentType<LucideProps>> = {
  server: Cpu,
  database: Database,
  github: GitHubMark as ComponentType<LucideProps>,
  searches: Radar,
  'pr-sync': GitPullRequest,
  stability: Activity,
  config: Settings2,
}

/** One card per system: a status light and word, the headline, what it means, and the key facts. */
function CheckCard({ check, index, wide }: { check: SystemCheck; index: number; wide: boolean }) {
  const s = STATUS[check.status]
  const Icon = ICON[check.id] ?? Activity
  return (
    <li
      className={cx('flex animate-fade-up flex-col rounded-2xl border bg-surface p-5 shadow-sm shadow-black/5 transition-colors', wide && 'xl:col-span-3', check.status === 'ok' ? 'border-line hover:border-line-strong' : s.border)}
      style={{ animationDelay: `${index * 60}ms` } as CSSProperties}
      data-testid={`check-${check.id}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold">
          <span className={cx('grid h-8 w-8 place-items-center rounded-lg', check.status === 'ok' ? 'bg-surface-2 text-muted' : cx(s.soft, s.text))}>
            <Icon aria-hidden className="h-4 w-4" />
          </span>
          {check.name}
        </h3>
        <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold', s.soft, s.text)}>
          <StatusLight status={check.status} />
          {s.label}
        </span>
      </div>
      <p className="mt-3 font-mono text-lg font-bold">{check.headline}</p>
      <p className={cx('mt-1 text-sm', check.status === 'ok' ? 'text-muted' : s.text)}>{check.note}</p>
      {check.facts.length > 0 && (
        <dl className={cx('mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-dashed border-line pt-3 text-xs', wide && 'xl:grid-cols-6')}>
          {check.facts.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-muted">{f.label}</dt>
              <dd className={cx('font-mono font-semibold break-words', f.value === 'MISSING' && 'text-danger')}>
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}

/** Admin: one card per system (server, database, GitHub, searches, PR sync, stability, config) with its status. */
export default function SystemChecks({ checks }: { checks: SystemCheck[] }) {
  return (
    <section aria-labelledby="checks-title">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// systems</p>
      <h2 id="checks-title" className="mt-2 text-3xl font-bold tracking-tight">
        System <span className="text-accent">checks</span>
      </h2>
      <p className="mt-1 text-sm text-muted">Each part of OpenXP, checked when you open this page or press Refresh.</p>
      <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {checks.map((c, i) => (
          <CheckCard key={c.id} check={c} index={i} wide={i === checks.length - 1 && checks.length % 3 === 1} />
        ))}
      </ul>
    </section>
  )
}
