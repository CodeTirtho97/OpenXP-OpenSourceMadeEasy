import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { deleteAccount, updateMe } from '../api/account'
import { useMe, usePlan } from '../hooks/useMe'
import PlanBadge from '../components/PlanBadge'
import type { Me, PlanLimits } from '../types/user'

const POPULAR = ['JavaScript', 'TypeScript', 'Python', 'Java', 'Go', 'Rust', 'C++', 'C#', 'Ruby', 'PHP', 'Kotlin']
const field = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900'
const card = 'rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900'

function Preferences({ me }: { me: Me }) {
  const queryClient = useQueryClient()
  const [langs, setLangs] = useState<string[]>(me.preferredLangs)
  const [custom, setCustom] = useState('')
  const [goal, setGoal] = useState(me.weeklyGoal)
  const save = useMutation({
    mutationFn: () => updateMe({ preferredLangs: langs, weeklyGoal: goal }),
    onSuccess: (user) => queryClient.setQueryData(['me'], { user }),
  })

  const toggle = (lang: string) => setLangs((l) => (l.includes(lang) ? l.filter((x) => x !== lang) : [...l, lang]))
  function addCustom(e: FormEvent) {
    e.preventDefault()
    const v = custom.trim()
    if (v && !langs.includes(v)) setLangs([...langs, v])
    setCustom('')
  }

  return (
    <section className={card} aria-labelledby="prefs-title">
      <h2 id="prefs-title" className="text-lg font-bold">Preferences</h2>
      <fieldset className="mt-3">
        <legend className="text-sm font-medium">Languages you want to contribute in</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {[...new Set([...POPULAR, ...langs])].map((lang) => (
            <button
              key={lang}
              type="button"
              aria-pressed={langs.includes(lang)}
              onClick={() => toggle(lang)}
              className={`rounded-full border px-3 py-1 text-sm ${
                langs.includes(lang) ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {lang}
            </button>
          ))}
        </div>
        <form onSubmit={addCustom} className="mt-2 flex gap-2">
          <input className={field} placeholder="Other language…" aria-label="Other language" value={custom} onChange={(e) => setCustom(e.target.value)} />
          <button type="submit" className="rounded-md border border-slate-300 px-3 text-sm dark:border-slate-700">
            Add
          </button>
        </form>
      </fieldset>

      <label className="mt-4 flex max-w-xs flex-col gap-1 text-sm font-medium">
        Weekly goal (merged PRs per week)
        <input className={field} type="number" min={0} max={100} value={goal} onChange={(e) => setGoal(Math.max(0, Number(e.target.value) || 0))} />
      </label>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {save.isPending ? 'Saving…' : 'Save preferences'}
        </button>
        {save.isSuccess && <span className="text-sm text-emerald-700 dark:text-emerald-400">Saved.</span>}
        {save.isError && (
          <span role="alert" className="text-sm text-rose-600">
            {(save.error as Error).message}
          </span>
        )}
      </div>
    </section>
  )
}

const LIMIT_ROWS: { key: keyof PlanLimits; label: string; usageKey?: 'freshFetches' | 'prSyncs' | 'gsocRefreshes' }[] = [
  { key: 'freshFetchesPerDay', label: 'Fresh GitHub searches per day', usageKey: 'freshFetches' },
  { key: 'maxLanguagesPerSearch', label: 'Languages per search' },
  { key: 'maxActiveClaims', label: 'Active claims' },
  { key: 'maxSavedPresets', label: 'Saved filter presets' },
  { key: 'prSyncsPerDay', label: 'Manual PR syncs per day', usageKey: 'prSyncs' },
  { key: 'gsocRefreshesPerDay', label: 'GSoC meter refreshes per day', usageKey: 'gsocRefreshes' },
]

function PlanCard({ me }: { me: Me }) {
  const { data } = usePlan()
  return (
    <section className={card} aria-labelledby="plan-title">
      <div className="flex items-center gap-2">
        <h2 id="plan-title" className="text-lg font-bold">Your plan</h2>
        <PlanBadge plan={me.plan} />
      </div>
      {me.planExpiresAt && me.plan === 'pro' && <p className="mt-1 text-sm text-slate-500">Pro until {new Date(me.planExpiresAt).toLocaleDateString()}</p>}
      {data && (
        <table className="mt-3 w-full text-sm">
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {LIMIT_ROWS.map((row) => {
              const limit = data.limits[row.key] as number | null
              return (
                <tr key={row.key}>
                  <th scope="row" className="py-2 text-left font-normal text-slate-600 dark:text-slate-300">{row.label}</th>
                  <td className="py-2 text-right tabular-nums">
                    {row.usageKey && <span className="text-slate-500">{data.usage[row.usageKey]} used · </span>}
                    {limit === null ? 'Unlimited' : limit}
                  </td>
                </tr>
              )
            })}
            <tr>
              <th scope="row" className="py-2 text-left font-normal text-slate-600 dark:text-slate-300">Resume export</th>
              <td className="py-2 text-right">{data.limits.resumeFormats.map((f) => (f === 'md' ? 'Markdown' : 'LaTeX')).join(', ')}</td>
            </tr>
          </tbody>
        </table>
      )}
      {me.plan === 'free' && <p className="mt-3 text-sm text-slate-500">Pro raises these limits. For now it is granted by the admin.</p>}
    </section>
  )
}

function DangerZone({ me }: { me: Me }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState('')
  const remove = useMutation({
    mutationFn: () => deleteAccount(confirm),
    onSuccess: () => {
      queryClient.clear()
      navigate('/', { replace: true })
    },
  })

  return (
    <section className="rounded-xl border border-rose-300 bg-white p-5 dark:border-rose-900 dark:bg-slate-900" aria-labelledby="danger-title">
      <h2 id="danger-title" className="text-lg font-bold text-rose-700 dark:text-rose-400">Delete account</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        This permanently deletes your account, XP, claims and tracked PRs, signs you out everywhere, and revokes OpenXP's GitHub access. It can't be undone.
      </p>
      <label className="mt-3 flex max-w-sm flex-col gap-1 text-sm">
        Type <strong>{me.login}</strong> to confirm
        <input className={field} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
      </label>
      <button
        type="button"
        disabled={confirm !== me.login || remove.isPending}
        onClick={() => remove.mutate()}
        className="mt-3 rounded-md bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {remove.isPending ? 'Deleting…' : 'Delete my account'}
      </button>
      {remove.isError && (
        <p role="alert" className="mt-2 text-sm text-rose-600">
          {(remove.error as Error).message}
        </p>
      )}
    </section>
  )
}

export default function Settings() {
  const { me } = useMe()
  if (!me) return null
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Settings</h1>
      <Preferences me={me} />
      <PlanCard me={me} />
      <DangerZone me={me} />
    </div>
  )
}
