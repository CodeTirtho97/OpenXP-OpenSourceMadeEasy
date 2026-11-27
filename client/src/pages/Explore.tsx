import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { fetchIssues, fetchSearchStatus, startSearch } from '../api/search'
import IssueRow from '../components/IssueRow'
import UpgradePrompt from '../components/UpgradePrompt'
import UsageMeter from '../components/UsageMeter'
import { useMe, usePlan } from '../hooks/useMe'
import type { SearchFilters, SearchStatus } from '../types/search'

const POPULAR = ['JavaScript', 'TypeScript', 'Python', 'Java', 'Go', 'Rust', 'C++', 'C#', 'Ruby', 'PHP', 'Kotlin']
const STAR_PRESETS = [10, 100, 1000, 5000]
const STEP_TEXT: Record<string, string> = {
  queued: 'Waiting for a free slot…',
  repos: 'Finding active repositories…',
  issues: 'Collecting open, unassigned issues…',
  details: 'Checking repo health and maintainer reply times…',
  competition: 'Checking who else wants to work on them…',
  classify: 'Sorting issues by level and difficulty…',
}
const field = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900'

const splitList = (v: string | null) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : [])
const isRunning = (s?: SearchStatus) => s?.status === 'PENDING' || s?.status === 'RUNNING'

/** Filters live in the URL so a search can be bookmarked, shared and survives a reload. */
function useUrlFilters(): [SearchFilters | null, (f: SearchFilters) => void] {
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => {
    const languages = splitList(params.get('languages'))
    if (languages.length === 0) return null
    return { languages, minStars: Math.max(0, Number(params.get('minStars')) || 0), topics: splitList(params.get('topics')) }
  }, [params])
  const set = (f: SearchFilters) => {
    const next = new URLSearchParams({ languages: f.languages.join(','), minStars: String(f.minStars) })
    if (f.topics.length) next.set('topics', f.topics.join(','))
    setParams(next)
  }
  return [filters, set]
}

export default function Explore() {
  const { me } = useMe()
  const { data: plan } = usePlan()
  const queryClient = useQueryClient()
  const [filters, setFilters] = useUrlFilters()
  const maxLangs = plan?.limits.maxLanguagesPerSearch ?? null

  // Form state (starts from the URL, else the user's preferred languages)
  const [languages, setLanguages] = useState<string[]>(filters?.languages ?? (me?.preferredLangs ?? []).slice(0, maxLangs ?? 2))
  const [minStars, setMinStars] = useState(filters?.minStars ?? 100)
  const [topics, setTopics] = useState((filters?.topics ?? []).join(', '))
  const [page, setPage] = useState(1)

  // The profile may still be loading on first render: prefill the user's languages once it arrives
  const prefilled = useRef(Boolean(filters))
  useEffect(() => {
    if (prefilled.current || !me) return
    prefilled.current = true
    setLanguages((current) => (current.length ? current : me.preferredLangs.slice(0, maxLangs ?? 2)))
  }, [me, maxLangs])

  const statusKey = ['search-status', filters]
  const status = useQuery({
    queryKey: statusKey,
    queryFn: () => fetchSearchStatus(filters!),
    enabled: Boolean(filters),
    refetchInterval: (q) => (isRunning(q.state.data) ? 2000 : false),
  })
  const s = status.data

  const searchKey = s?.searchKey
  const issues = useQuery({
    queryKey: ['issues', searchKey, page],
    queryFn: () => fetchIssues(searchKey!, page),
    enabled: Boolean(searchKey && s?.hasResults),
    placeholderData: keepPreviousData,
    // Early results arrive while a fetch is still running: keep them fresh until it finishes
    refetchInterval: isRunning(s) ? 4000 : false,
  })

  // When a fetch finishes, reload the list and the usage meter
  const finished = s?.status === 'DONE' ? s.fetchedAt : null
  useEffect(() => {
    if (finished) {
      queryClient.invalidateQueries({ queryKey: ['issues', searchKey] })
      queryClient.invalidateQueries({ queryKey: ['plan'] })
    }
  }, [finished, searchKey, queryClient])

  const run = useMutation({
    mutationFn: ({ f, force }: { f: SearchFilters; force: boolean }) => startSearch(f, force),
    onSuccess: async (result, { f }) => {
      // A status request that started before the search could otherwise overwrite this with NONE
      await queryClient.cancelQueries({ queryKey: ['search-status', f] })
      queryClient.setQueryData(['search-status', f], result)
      queryClient.invalidateQueries({ queryKey: ['plan'] })
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    const f: SearchFilters = {
      languages,
      minStars,
      topics: topics.split(',').map((t) => t.trim()).filter(Boolean),
    }
    setPage(1)
    setFilters(f)
    run.mutate({ f, force: false })
  }

  const toggleLang = (lang: string) =>
    setLanguages((l) => (l.includes(lang) ? l.filter((x) => x !== lang) : maxLangs !== null && l.length >= maxLangs ? l : [...l, lang]))

  const choices = [...new Set([...(me?.preferredLangs ?? []), ...POPULAR, ...languages])]
  const shownStatus = s ?? run.data
  const pages = issues.data ? Math.max(1, Math.ceil(issues.data.total / issues.data.pageSize)) : 1

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Explore</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">Find open, unassigned issues in active repos. Results are shared, so popular searches are instant.</p>
        </div>
        <UsageMeter />
      </header>

      <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" aria-label="Search GitHub">
        <fieldset>
          <legend className="text-sm font-medium">
            Languages{maxLangs !== null && <span className="font-normal text-slate-500"> (up to {maxLangs} on your plan)</span>}
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {choices.map((lang) => {
              const selected = languages.includes(lang)
              const blocked = !selected && maxLangs !== null && languages.length >= maxLangs
              return (
                <button
                  key={lang}
                  type="button"
                  aria-pressed={selected}
                  disabled={blocked}
                  onClick={() => toggleLang(lang)}
                  className={`rounded-full border px-3 py-1 text-sm disabled:opacity-40 ${
                    selected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
                  }`}
                >
                  {lang}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Minimum stars
            <input className={`${field} w-28`} type="number" min={0} value={minStars} onChange={(e) => setMinStars(Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <div className="flex gap-1 pb-1">
            {STAR_PRESETS.map((n) => (
              <button key={n} type="button" onClick={() => setMinStars(n)} className="rounded-full border border-slate-300 px-2.5 py-0.5 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                {n.toLocaleString()}+
              </button>
            ))}
          </div>
          <label className="flex grow flex-col gap-1 text-sm font-medium">
            Topics (optional, comma-separated)
            <input className={field} placeholder="e.g. web, cli" value={topics} onChange={(e) => setTopics(e.target.value)} />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={languages.length === 0 || run.isPending} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            Search
          </button>
          {filters && shownStatus?.hasResults && !isRunning(shownStatus) && (
            <button
              type="button"
              onClick={() => run.mutate({ f: filters, force: true })}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              title="Fetch fresh results from GitHub now (uses one of today's fresh searches)"
            >
              Refresh now
            </button>
          )}
          <span className="text-xs text-slate-500">A new search uses one fresh search unless someone fetched it in the last few hours.</span>
        </div>
      </form>

      <UpgradePrompt error={run.error} />
      {run.error && !(run.error instanceof ApiError && ['QUOTA_EXCEEDED', 'PLAN_LIMIT'].includes(run.error.code)) && (
        <p role="alert" className="text-sm text-rose-600">
          {(run.error as Error).message}
        </p>
      )}

      {shownStatus && isRunning(shownStatus) && (
        <div role="status" className="flex items-center gap-3 rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900 dark:bg-indigo-900/30 dark:text-indigo-200">
          <span className="h-3 w-3 animate-pulse rounded-full bg-indigo-500" aria-hidden />
          <span>
            Fetching fresh results from GitHub. {STEP_TEXT[shownStatus.step ?? 'queued'] ?? ''} This can take a minute.
            {shownStatus.hasResults && ' Showing what we have so far; details fill in as they arrive.'}
          </span>
        </div>
      )}
      {shownStatus?.status === 'FAILED' && (
        <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-900/30 dark:text-rose-200">
          {shownStatus.error ?? 'The fetch failed.'} {shownStatus.hasResults && 'Showing the previous results.'}
        </p>
      )}
      {run.data?.stale && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
          You're out of fresh searches for today, so these are the latest shared results (from {new Date(run.data.fetchedAt!).toLocaleString()}).
        </p>
      )}

      {!filters && <p className="text-slate-600 dark:text-slate-300">Pick a language or two and press Search.</p>}
      {filters && shownStatus?.status === 'NONE' && !run.isPending && <p className="text-slate-600 dark:text-slate-300">No results for this search yet. Press Search to fetch them.</p>}

      {issues.data && (
        <section aria-label="Results" className="space-y-3">
          <p className="text-sm text-slate-500">
            {issues.data.total} open issue{issues.data.total === 1 ? '' : 's'}
            {shownStatus?.fetchedAt && ` · updated ${new Date(shownStatus.fetchedAt).toLocaleString()}`}
          </p>
          <ul className="space-y-3">
            {issues.data.issues.map((issue) => (
              <IssueRow key={issue.id} issue={issue} />
            ))}
          </ul>
          {pages > 1 && (
            <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pages">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-md border px-3 py-1 disabled:opacity-40">
                Previous
              </button>
              <span>
                Page {page} of {pages}
              </span>
              <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-md border px-3 py-1 disabled:opacity-40">
                Next
              </button>
            </nav>
          )}
        </section>
      )}
    </div>
  )
}
