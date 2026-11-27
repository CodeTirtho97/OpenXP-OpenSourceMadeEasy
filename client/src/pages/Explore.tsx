import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { fetchFeed } from '../api/feed'
import { fetchSearchStatus, startSearch } from '../api/search'
import FeedFilters from '../components/FeedFilters'
import IssueCard from '../components/IssueCard'
import SavedFilters from '../components/SavedFilters'
import UpgradePrompt from '../components/UpgradePrompt'
import UsageMeter from '../components/UsageMeter'
import { useMe, usePlan } from '../hooks/useMe'
import { useViewParams, VIEW_KEYS } from '../hooks/useViewParams'
import type { WidenSuggestion } from '../types/feed'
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
const WIDEN_TEXT: Record<WidenSuggestion, string> = {
  clearFilters: 'Clear the filters',
  showEasier: 'Include easier levels (50% XP)',
  showLowHealth: 'Include low-health repos',
  minStars: 'Search smaller repos too',
  languages: 'Add another language to the search',
}
const field = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900'

const splitList = (v: string | null) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : [])
const isRunning = (s?: SearchStatus) => s?.status === 'PENDING' || s?.status === 'RUNNING'

/** The search's own filters (languages, minStars, topics) live in the URL; setting them keeps view filters. */
function useSearchFilters(): [SearchFilters | null, (f: SearchFilters) => void] {
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => {
    const languages = splitList(params.get('languages'))
    if (languages.length === 0) return null
    return { languages, minStars: Math.max(0, Number(params.get('minStars')) || 0), topics: splitList(params.get('topics')) }
  }, [params])
  const set = (f: SearchFilters) =>
    setParams((prev) => {
      const next = new URLSearchParams({ languages: f.languages.join(','), minStars: String(f.minStars) })
      if (f.topics.length) next.set('topics', f.topics.join(','))
      for (const k of VIEW_KEYS) if (k !== 'page' && prev.get(k) !== null) next.set(k, prev.get(k)!)
      return next
    })
  return [filters, set]
}

export default function Explore() {
  const { me } = useMe()
  const { data: plan } = usePlan()
  const queryClient = useQueryClient()
  const [filters, setFilters] = useSearchFilters()
  const view = useViewParams()
  const maxLangs = plan?.limits.maxLanguagesPerSearch ?? null
  const formRef = useRef<HTMLFormElement>(null)

  // Search form (starts from the URL, else the user's preferred languages)
  const [languages, setLanguages] = useState<string[]>(filters?.languages ?? (me?.preferredLangs ?? []).slice(0, maxLangs ?? 2))
  const [minStars, setMinStars] = useState(filters?.minStars ?? 100)
  const [topics, setTopics] = useState((filters?.topics ?? []).join(', '))

  // The profile may still be loading on first render: prefill the user's languages once it arrives
  const prefilled = useRef(Boolean(filters))
  useEffect(() => {
    if (prefilled.current || !me) return
    prefilled.current = true
    setLanguages((current) => (current.length ? current : me.preferredLangs.slice(0, maxLangs ?? 2)))
  }, [me, maxLangs])

  const status = useQuery({
    queryKey: ['search-status', filters],
    queryFn: () => fetchSearchStatus(filters!),
    enabled: Boolean(filters),
    refetchInterval: (q) => (isRunning(q.state.data) ? 2000 : false),
  })

  const run = useMutation({
    mutationFn: ({ f, force }: { f: SearchFilters; force: boolean }) => startSearch(f, force),
    onSuccess: async (result, { f }) => {
      // A status request that started before the search could otherwise overwrite this with NONE
      await queryClient.cancelQueries({ queryKey: ['search-status', f] })
      queryClient.setQueryData(['search-status', f], result)
      queryClient.invalidateQueries({ queryKey: ['plan'] })
    },
  })
  const s = status.data ?? run.data
  const searchKey = s?.searchKey

  // The feed: changing a view filter only re-queries our database, never GitHub
  const feed = useQuery({
    queryKey: ['feed', searchKey, view.apiParams.toString()],
    queryFn: () => fetchFeed(searchKey!, view.apiParams),
    enabled: Boolean(searchKey && s?.hasResults),
    placeholderData: keepPreviousData,
    refetchInterval: isRunning(s) ? 4000 : false, // early results refine while a fetch runs
  })

  const finished = s?.status === 'DONE' ? s.fetchedAt : null
  useEffect(() => {
    if (finished) {
      queryClient.invalidateQueries({ queryKey: ['feed', searchKey] })
      queryClient.invalidateQueries({ queryKey: ['plan'] })
    }
  }, [finished, searchKey, queryClient])

  function submit(e?: FormEvent, override?: Partial<SearchFilters>) {
    e?.preventDefault()
    const f: SearchFilters = {
      languages,
      minStars,
      topics: topics.split(',').map((t) => t.trim()).filter(Boolean),
      ...override,
    }
    setFilters(f)
    run.mutate({ f, force: false })
  }

  function widen(w: WidenSuggestion) {
    if (w === 'clearFilters') view.clearView()
    else if (w === 'showEasier') view.set('showEasier', 'true')
    else if (w === 'showLowHealth') view.set('showLowHealth', 'true')
    else if (w === 'minStars') {
      const lower = Math.max(0, Math.floor((filters?.minStars ?? minStars) / 10))
      setMinStars(lower)
      submit(undefined, { minStars: lower })
    } else formRef.current?.scrollIntoView?.({ behavior: 'smooth' })
  }

  const toggleLang = (lang: string) =>
    setLanguages((l) => (l.includes(lang) ? l.filter((x) => x !== lang) : maxLangs !== null && l.length >= maxLangs ? l : [...l, lang]))
  const choices = [...new Set([...(me?.preferredLangs ?? []), ...POPULAR, ...languages])]
  const data = feed.data
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Explore</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">Open, unassigned issues at your level. Results are shared, so popular searches are instant.</p>
        </div>
        <UsageMeter />
      </header>

      <form ref={formRef} onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" aria-label="Search GitHub">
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
          {filters && s?.hasResults && !isRunning(s) && (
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

      {s && isRunning(s) && (
        <div role="status" className="flex items-center gap-3 rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900 dark:bg-indigo-900/30 dark:text-indigo-200">
          <span className="h-3 w-3 animate-pulse rounded-full bg-indigo-500" aria-hidden />
          <span>
            Fetching fresh results from GitHub. {STEP_TEXT[s.step ?? 'queued'] ?? ''} This can take a minute.
            {s.hasResults && ' Showing what we have so far; details fill in as they arrive.'}
          </span>
        </div>
      )}
      {s?.status === 'FAILED' && (
        <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-900/30 dark:text-rose-200">
          {s.error ?? 'The fetch failed.'} {s.hasResults && 'Showing the previous results.'}
        </p>
      )}
      {run.data?.stale && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
          You're out of fresh searches for today, so these are the latest shared results (from {new Date(run.data.fetchedAt!).toLocaleString()}).
        </p>
      )}

      {!filters && <p className="text-slate-600 dark:text-slate-300">Pick a language or two and press Search.</p>}
      {filters && s?.status === 'NONE' && !run.isPending && <p className="text-slate-600 dark:text-slate-300">No results for this search yet. Press Search to fetch them.</p>}

      {filters && s?.hasResults && (
        <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
          <FeedFilters view={view} facets={data?.facets} userLevel={data?.userLevel ?? me?.level ?? 1} />

          <section aria-label="Results" className="min-w-0 space-y-3">
            <SavedFilters view={view} />
            {data && (
              <p className="text-sm text-slate-500">
                {data.total} issue{data.total === 1 ? '' : 's'} for you at L{data.userLevel}
                {data.truncated && ' (showing the 500 newest matches)'}
                {s.fetchedAt && ` · updated ${new Date(s.fetchedAt).toLocaleString()}`}
              </p>
            )}

            {data && data.widenSuggestions.length > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200" data-testid="widen">
                <p>Only a few issues match. Try:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {data.widenSuggestions.map((w) => (
                    <button key={w} type="button" onClick={() => widen(w)} className="rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs hover:bg-amber-100 dark:bg-transparent">
                      {WIDEN_TEXT[w]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <ul className="space-y-3">
              {data?.issues.map((issue) => (
                <IssueCard key={issue.id} issue={issue} />
              ))}
            </ul>

            {pages > 1 && (
              <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pages">
                <button type="button" disabled={view.page <= 1} onClick={() => view.setPage(view.page - 1)} className="rounded-md border px-3 py-1 disabled:opacity-40">
                  Previous
                </button>
                <span>
                  Page {view.page} of {pages}
                </span>
                <button type="button" disabled={view.page >= pages} onClick={() => view.setPage(view.page + 1)} className="rounded-md border px-3 py-1 disabled:opacity-40">
                  Next
                </button>
              </nav>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
