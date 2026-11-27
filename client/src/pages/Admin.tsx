import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchAdminUsers, setUserPlan } from '../api/account'
import PlanBadge from '../components/PlanBadge'
import type { AdminUser } from '../types/user'

const field = 'rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900'
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—')

function PlanEditor({ user }: { user: AdminUser }) {
  const queryClient = useQueryClient()
  const [plan, setPlan] = useState<'free' | 'pro'>(user.storedPlan)
  const [expires, setExpires] = useState(user.planExpiresAt ? user.planExpiresAt.slice(0, 10) : '')
  const save = useMutation({
    mutationFn: () => setUserPlan(user.githubId, { plan, expiresAt: plan === 'pro' && expires ? new Date(`${expires}T23:59:59Z`).toISOString() : null }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  })

  if (user.plan === 'admin') return <span className="text-xs text-slate-500">Admin (set in ADMIN_GITHUB_IDS)</span>
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label={`Plan for ${user.login}`} className={field} value={plan} onChange={(e) => setPlan(e.target.value as 'free' | 'pro')}>
        <option value="free">Free</option>
        <option value="pro">Pro</option>
      </select>
      {plan === 'pro' && (
        <input aria-label={`Pro expiry for ${user.login}`} type="date" className={field} value={expires} onChange={(e) => setExpires(e.target.value)} title="Leave empty for no expiry" />
      )}
      <button type="button" onClick={() => save.mutate()} disabled={save.isPending} className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50">
        Save
      </button>
      {save.isSuccess && <span className="text-xs text-emerald-600">Saved</span>}
      {save.isError && <span className="text-xs text-rose-600">{(save.error as Error).message}</span>}
    </div>
  )
}

export default function Admin() {
  const { data, error, isPending } = useQuery({ queryKey: ['admin-users'], queryFn: fetchAdminUsers })

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Admin</h1>
      <p className="text-sm text-slate-600 dark:text-slate-300">Grant or remove Pro. Until billing exists, this is how Pro is given out.</p>
      {isPending && <p>Loading…</p>}
      {error && <p role="alert" className="text-rose-600">{(error as Error).message}</p>}
      {data && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800">
              <tr>
                <th scope="col" className="px-3 py-2">User</th>
                <th scope="col" className="px-3 py-2">Plan</th>
                <th scope="col" className="px-3 py-2">Level / XP</th>
                <th scope="col" className="px-3 py-2">Searches today</th>
                <th scope="col" className="px-3 py-2">Joined</th>
                <th scope="col" className="px-3 py-2">Last sign-in</th>
                <th scope="col" className="px-3 py-2">Change plan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.users.map((u) => (
                <tr key={u.githubId}>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <img src={u.avatarUrl} alt="" className="h-6 w-6 rounded-full" />
                      {u.login}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <PlanBadge plan={u.plan} />
                    {u.planExpiresAt && u.plan === 'pro' && <span className="ml-1 text-xs text-slate-500">until {date(u.planExpiresAt)}</span>}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    L{u.level} · {u.totalPoints}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{u.usageToday.freshFetches}</td>
                  <td className="px-3 py-2">{date(u.createdAt)}</td>
                  <td className="px-3 py-2">{date(u.lastLoginAt)}</td>
                  <td className="px-3 py-2">
                    <PlanEditor user={u} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
