import { useState } from 'react'
import { useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { ArrowUpDown, Search, TriangleAlert } from 'lucide-react'
import { setUserPlan } from '../../api/account'
import type { ControlData } from '../../types/admin'
import type { AdminUser } from '../../types/user'
import { cx } from '../../utils/cx'
import { ago } from '../../utils/format'
import PlanBadge from '../plans/PlanBadge'
import { buttonClass } from '../ui/buttonClass'
import { fieldClass } from '../ui/fieldClass'
import LevelBadge from '../ui/LevelBadge'

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—')

/** Grant or remove Pro (the only change this page makes, as before). Admins come from ADMIN_GITHUB_IDS. */
function PlanEditor({ user }: { user: AdminUser }) {
  const queryClient = useQueryClient()
  const [plan, setPlan] = useState<'free' | 'pro'>(user.storedPlan)
  const [expires, setExpires] = useState(user.planExpiresAt ? user.planExpiresAt.slice(0, 10) : '')
  const save = useMutation({
    mutationFn: () => setUserPlan(user.githubId, { plan, expiresAt: plan === 'pro' && expires ? new Date(`${expires}T23:59:59Z`).toISOString() : null }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  })

  if (user.plan === 'admin') return <span className="text-xs text-muted">Admin (set in ADMIN_GITHUB_IDS)</span>
  return (
    <div className="flex items-center justify-end gap-2 whitespace-nowrap">
      <select aria-label={`Plan for ${user.login}`} className={cx(fieldClass, 'py-1 text-xs')} value={plan} onChange={(e) => setPlan(e.target.value as 'free' | 'pro')}>
        <option value="free">Free</option>
        <option value="pro">Pro</option>
      </select>
      {plan === 'pro' && (
        <input aria-label={`Pro expiry for ${user.login}`} type="date" className={cx(fieldClass, 'py-1 text-xs')} value={expires} onChange={(e) => setExpires(e.target.value)} />
      )}
      <button type="button" onClick={() => save.mutate()} disabled={save.isPending} className={buttonClass('secondary', 'sm')}>
        Save
      </button>
      {save.isSuccess && <span className="text-xs text-success">Saved</span>}
      {save.isError && <span className="text-xs text-danger">{(save.error as Error).message}</span>}
    </div>
  )
}

/** Players per level: one series, so no legend; each bar is labelled with its count. */
function LevelBars({ byLevel }: { byLevel: NonNullable<ControlData['players']>['byLevel'] }) {
  const max = Math.max(1, ...byLevel.map((l) => l.count))
  return (
    <figure className="rounded-2xl border border-line bg-surface p-5">
      <figcaption className="text-sm font-semibold">Players per level</figcaption>
      <ul className="mt-4 space-y-2">
        {byLevel.map((l, i) => (
          <li key={l.level} className="grid grid-cols-[7rem_1fr_2.5rem] items-center gap-3 text-xs">
            <span className="flex items-center gap-2">
              <LevelBadge level={l.level} size="sm" />
              <span className="truncate text-muted">{l.name}</span>
            </span>
            <span className="h-2.5 overflow-hidden rounded-full bg-surface-2">
              <span className="block h-full origin-left animate-bar-fill rounded-full bg-level" style={{ width: `${(l.count / max) * 100}%`, animationDelay: `${i * 60}ms` }} />
            </span>
            <span className="text-right font-mono font-semibold tabular-nums">{l.count}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

type SortKey = 'totalPoints' | 'lastLoginAt' | 'createdAt' | 'merges'
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'totalPoints', label: 'XP' },
  { key: 'merges', label: 'Merges' },
  { key: 'lastLoginAt', label: 'Last sign-in' },
  { key: 'createdAt', label: 'Joined' },
]
const sortValue = (u: AdminUser, k: SortKey) => (k === 'lastLoginAt' || k === 'createdAt' ? Date.parse(u[k] ?? '') || 0 : u[k])

/** Totals, players per level and the player table (search, sort, Pro editor). */
export default function Players({ users, overview }: { users: UseQueryResult<{ users: AdminUser[] }>; overview: ControlData['players'] }) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortKey>('totalPoints')
  const list = (users.data?.users ?? []).filter((u) => u.login.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => sortValue(b, sort) - sortValue(a, sort))

  return (
    <section aria-labelledby="players-title">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// players</p>
      <h2 id="players-title" className="mt-2 text-3xl font-bold tracking-tight">
        Everyone <span className="text-accent">playing</span>
      </h2>

      {overview && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
          <div className="grid grid-cols-2 gap-3">
            {[
              ['Players', overview.total],
              ['Active, 7 days', overview.active7d],
              ['New, 7 days', overview.new7d],
              ['Pro', overview.byPlan.pro],
            ].map(([label, n]) => (
              <div key={label} className="rounded-2xl border border-line bg-surface p-4">
                <p className="text-xs text-muted">{label}</p>
                <p className="mt-1 font-mono text-3xl font-bold tabular-nums">{n}</p>
              </div>
            ))}
          </div>
          <LevelBars byLevel={overview.byLevel} />
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label className="relative">
          <span className="sr-only">Search players</span>
          <Search aria-hidden className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by login" className={cx(fieldClass, 'w-56 pl-8')} />
        </label>
        <div role="group" aria-label="Sort by" className="flex flex-wrap items-center gap-1.5 text-xs">
          <ArrowUpDown aria-hidden className="h-3.5 w-3.5 text-muted" />
          {SORTS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={sort === s.key}
              onClick={() => setSort(s.key)}
              className={cx('rounded-full border px-2.5 py-1 font-semibold transition-colors', sort === s.key ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-fg')}
            >
              {s.label}
            </button>
          ))}
        </div>
        <span className="ml-auto font-mono text-xs text-muted">{users.data ? `${list.length} of ${users.data.users.length}` : ''}</span>
      </div>

      {users.isPending && <p className="mt-4 font-mono text-sm text-muted">Loading players…</p>}
      {users.error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {(users.error as Error).message}
        </p>
      )}
      {users.data && (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line font-mono text-[10px] tracking-[0.14em] text-muted uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-normal">Player</th>
                <th scope="col" className="px-3 py-3 font-normal">Plan</th>
                <th scope="col" className="px-3 py-3 font-normal">Level | XP</th>
                <th scope="col" className="px-3 py-3 text-right font-normal">Merges</th>
                <th scope="col" className="px-3 py-3 text-right font-normal">Open claims</th>
                <th scope="col" className="px-3 py-3 text-right font-normal">Searches today</th>
                <th scope="col" className="px-3 py-3 font-normal">Last seen | PR sync</th>
                <th scope="col" className="px-4 py-3 text-right font-normal">Plan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.map((u) => (
                <tr key={u.githubId} className="transition-colors hover:bg-surface-2/50">
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-2">
                      {u.avatarUrl ? <img src={u.avatarUrl} alt="" className="h-7 w-7 rounded-full" /> : <span className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft font-mono text-xs font-bold text-accent uppercase">{u.login.slice(0, 1)}</span>}
                      <span className="leading-tight">
                        <span className="block font-mono font-semibold">{u.login}</span>
                        <span className="block text-[10px] whitespace-nowrap text-muted">joined {date(u.createdAt)}</span>
                      </span>
                      {!u.githubAccessOk && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-warn-soft px-1 py-px text-[10px] font-semibold whitespace-nowrap text-warn">
                          <TriangleAlert aria-hidden className="h-3 w-3" /> re-sign-in<span className="sr-only">: GitHub access revoked or expired</span>
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <PlanBadge plan={u.plan} />
                    {u.planExpiresAt && u.plan === 'pro' && <span className="ml-1 text-xs text-muted">until {date(u.planExpiresAt)}</span>}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <LevelBadge level={u.level} size="sm" />
                      <span className="text-xp">{u.totalPoints.toLocaleString()}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{u.merges}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{u.openClaims}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{u.usageToday.freshFetches}</td>
                  <td className="px-3 py-2.5 text-xs leading-tight whitespace-nowrap text-muted">
                    <span className="block text-fg">{u.lastLoginAt ? ago(u.lastLoginAt) : '—'}</span>
                    <span className="block">{u.lastPrSyncAt ? `synced ${ago(u.lastPrSyncAt)}` : 'never synced'}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    <PlanEditor user={u} />
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-sm text-muted">
                    No player matches "{q}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
