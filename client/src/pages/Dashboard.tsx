import { Link } from 'react-router'
import { useMe } from '../hooks/useMe'
import UsageMeter from '../components/UsageMeter'

export default function Dashboard() {
  const { me } = useMe()
  if (!me) return null
  const p = me.progress

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Welcome, {me.login}!</h1>

      <section aria-labelledby="level-title" className="rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 p-6 text-white">
        <p className="text-sm text-indigo-100">Your level</p>
        <h2 id="level-title" className="text-2xl font-bold">
          L{p.level} {p.name}
        </h2>
        <p className="mt-1 text-indigo-100">
          <span className="text-3xl font-extrabold text-white tabular-nums">{me.totalPoints}</span> XP
        </p>
        <div className="mt-4">
          <div
            className="h-3 overflow-hidden rounded-full bg-white/25"
            role="progressbar"
            aria-label="Progress to the next level"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={p.percent}
          >
            <div className="h-full rounded-full bg-white" style={{ width: `${p.percent}%` }} />
          </div>
          <p className="mt-2 text-sm text-indigo-100">
            {p.nextLevel ? `${p.pointsNeeded} XP to L${p.nextLevel} ${p.nextName}` : 'Top level reached. Legend!'}
          </p>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-bold">Find your next issue</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Search GitHub for open, unassigned issues in active repos, each with a level, difficulty and XP.
          </p>
          <Link to="/explore" className="mt-3 inline-block rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700">
            Explore issues
          </Link>
          <div className="mt-3">
            <UsageMeter />
          </div>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-bold">How you earn XP</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Only merged PRs earn XP. Try the calculator to see what a PR is worth.</p>
          <Link to="/how-it-works" className="mt-3 inline-block text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
            How points work →
          </Link>
        </section>
      </div>

      {me.preferredLangs.length === 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
          Tip: pick your languages in{' '}
          <Link to="/settings" className="font-semibold underline">
            Settings
          </Link>{' '}
          so suggestions fit you.
        </p>
      )}
    </div>
  )
}
