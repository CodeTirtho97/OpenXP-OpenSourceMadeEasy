import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { fetchSuggestions } from '../api/suggestions'
import SuggestionCard from '../components/SuggestionCard'
import UsageMeter from '../components/UsageMeter'
import { GsocMeterCard, HeatmapCard } from '../components/ProgressWidgets'
import Welcome from '../components/Welcome'
import { useMe } from '../hooks/useMe'
import type { Suggestions } from '../types/suggestions'

const card = 'rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900'

function StarterPath({ path }: { path: NonNullable<Suggestions['starterPath']> }) {
  return (
    <section aria-labelledby="starter-title" className={card}>
      <h2 id="starter-title" className="text-lg font-bold">
        Your starter path
      </h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{path.pointsToGo} XP to Level 2. Start here:</p>
      <ol className="mt-3 space-y-2 text-sm">
        {path.steps.map((s, i) => (
          <li key={s.id} className="flex items-start gap-2">
            <span aria-hidden className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs ${s.done ? 'bg-emerald-600 text-white' : 'border border-slate-300 dark:border-slate-600'}`}>
              {s.done ? '✓' : i + 1}
            </span>
            <span className={s.done ? 'text-slate-500 line-through' : ''}>
              {s.url && !s.done ? (
                <a href={s.url} target="_blank" rel="noreferrer" className="hover:underline">
                  {s.title}
                </a>
              ) : (
                s.title
              )}
              <span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span>
            </span>
          </li>
        ))}
      </ol>

      <h3 className="mt-4 text-sm font-semibold">Beginner-friendly repos</h3>
      <ul className="mt-2 grid gap-2 sm:grid-cols-3">
        {path.repos.map((r) => (
          <li key={r.fullName} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
            <a href={r.url} target="_blank" rel="noreferrer" className="font-semibold hover:underline">
              {r.fullName}
            </a>
            {r.practice && <span className="ml-1 rounded-full bg-indigo-100 px-1.5 text-xs text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">practice</span>}
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{r.note ?? r.description}</p>
            {r.stars !== null && <p className="mt-1 text-xs text-slate-500">⭐ {r.stars.toLocaleString()}</p>}
          </li>
        ))}
      </ul>

      {path.starterIssues.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">Easy issues in these repos</h3>
          <ul className="mt-2 grid gap-3 md:grid-cols-3">
            {path.starterIssues.map((i) => (
              <SuggestionCard key={i.id} issue={i} />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

export default function Dashboard() {
  const { me } = useMe()
  const suggestions = useQuery({ queryKey: ['suggestions'], queryFn: fetchSuggestions, staleTime: 60_000 })
  if (!me) return null
  const p = me.progress
  const s = suggestions.data
  const weekly = s?.weekly
  const weeklyPct = weekly && weekly.goal > 0 ? Math.min(100, Math.round((weekly.mergedThisWeek / weekly.goal) * 100)) : 0

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Welcome, {me.login}!</h1>
      <Welcome me={me} />

      <div className="grid gap-4 md:grid-cols-3">
        <section aria-labelledby="level-title" className="rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 p-6 text-white md:col-span-2">
          <p className="text-sm text-indigo-100">Your level</p>
          <h2 id="level-title" className="text-2xl font-bold">
            L{p.level} {p.name}
          </h2>
          <p className="mt-1 text-indigo-100">
            <span className="text-3xl font-extrabold text-white tabular-nums">{me.totalPoints}</span> XP
          </p>
          <div className="mt-4">
            <div className="h-3 overflow-hidden rounded-full bg-white/25" role="progressbar" aria-label="Progress to the next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.percent}>
              <div className="h-full rounded-full bg-white" style={{ width: `${p.percent}%` }} />
            </div>
            <p className="mt-2 text-sm text-indigo-100">{p.nextLevel ? `${p.pointsNeeded} XP to L${p.nextLevel} ${p.nextName}` : 'Top level reached. Legend!'}</p>
          </div>
        </section>

        <section aria-labelledby="weekly-title" className={card}>
          <h2 id="weekly-title" className="font-bold">
            This week
          </h2>
          {weekly ? (
            <>
              <p className="mt-2 text-3xl font-extrabold tabular-nums" data-testid="weekly">
                {weekly.mergedThisWeek} / {weekly.goal}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300">merged PRs (goal set in Settings)</p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-label="Weekly goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={weeklyPct}>
                <div className="h-full bg-emerald-500" style={{ width: `${weeklyPct}%` }} />
              </div>
              {weekly.goal > 0 && weekly.mergedThisWeek >= weekly.goal && <p className="mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">Goal reached. Nice!</p>}
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Loading…</p>
          )}
        </section>
      </div>

      {s?.starterPath && <StarterPath path={s.starterPath} />}

      {s?.nextUp && (
        <section aria-labelledby="next-title" className={card}>
          <h2 id="next-title" className="text-lg font-bold">
            Next up in {s.nextUp.basedOn.repoFullName}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Your PR{' '}
            <a href={s.nextUp.basedOn.prUrl} target="_blank" rel="noreferrer" className="hover:underline">
              #{s.nextUp.basedOn.prNumber}
            </a>{' '}
            was merged. A second PR in the same repo earns a bonus.
          </p>
          {s.nextUp.issue ? (
            <ul className="mt-3 max-w-md">
              <SuggestionCard issue={s.nextUp.issue} />
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No open issue there fits you right now. Check back after the next search refresh.</p>
          )}
        </section>
      )}

      <section aria-labelledby="top-title" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="top-title" className="text-lg font-bold">
            Top 3 for you
          </h2>
          <UsageMeter />
        </div>
        {suggestions.isPending && <p className="text-sm text-slate-500">Finding good matches…</p>}
        {suggestions.isError && (
          <p role="alert" className="text-sm text-rose-600">
            Couldn't load suggestions.
          </p>
        )}
        {s && s.top3.length > 0 && (
          <ul className="grid gap-3 md:grid-cols-3">
            {s.top3.map((i) => (
              <SuggestionCard key={i.id} issue={i} />
            ))}
          </ul>
        )}
        {s && s.top3.length === 0 && (
          <div className={card}>
            <p className="text-sm text-slate-600 dark:text-slate-300">No suggestions yet. Run a search on Explore and your best matches will show up here.</p>
            <Link to="/explore" className="mt-3 inline-block rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700">
              Explore issues
            </Link>
          </div>
        )}
        <p className="text-sm">
          <Link to="/explore" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
            See all issues on Explore →
          </Link>
          <span className="mx-2 text-slate-400">·</span>
          <Link to="/how-it-works" className="text-indigo-600 hover:underline dark:text-indigo-400">
            How points work
          </Link>
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <HeatmapCard />
        </div>
        <GsocMeterCard />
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
