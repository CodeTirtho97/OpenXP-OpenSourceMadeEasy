import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type FormEvent, type ReactNode } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { CircleAlert, Eraser, HeartPulse, Languages, Layers, Star, type LucideProps } from 'lucide-react'
import { updateMe } from '../api/account'
import { fetchClaims } from '../api/claims'
import { ApiError, retryUnlessClientError } from '../api/client'
import { fetchFeed } from '../api/feed'
import { fetchSearchStatus, startSearch } from '../api/search'
import ActiveFilters from '../components/explore/ActiveFilters'
import { NotFetchedYet, StartHere } from '../components/explore/ExploreEmpty'
import ExploreHero from '../components/explore/ExploreHero'
import FiltersDrawer from '../components/explore/FiltersDrawer'
import ResultsBar from '../components/explore/ResultsBar'
import Pagination from '../components/explore/Pagination'
import MissionSearch, { type SearchCost } from '../components/explore/MissionSearch'
import SearchProgress from '../components/explore/SearchProgress'
import IssueCard from '../components/explore/IssueCard'
import UpgradePrompt from '../components/plans/UpgradePrompt'
import Skeleton from '../components/dashboard/Skeleton'
import { useMe, usePlan } from '../hooks/useMe'
import { useRecordRecentFilters } from '../hooks/useRecentFilters'
import { useViewParams, VIEW_KEYS } from '../hooks/useViewParams'
import type { WidenSuggestion } from '../types/feed'
import type { SearchFilters, SearchStatus } from '../types/search'
import { cx } from '../utils/cx'
import { filterChips } from '../utils/filterLabels'

/** Issues per page. */
const PAGE_SIZE = 30
const WIDEN: Record<WidenSuggestion, { text: string; icon: ComponentType<LucideProps> }> = {
  clearFilters: { text: 'Clear the filters', icon: Eraser },
  showEasier: { text: 'Include easier levels (50% XP)', icon: Layers },
  showLowHealth: { text: 'Include low-health repos', icon: HeartPulse },
  minStars: { text: 'Search smaller repos too', icon: Star },
  languages: { text: 'Add another language to the search', icon: Languages },
}

const splitList = (v: string | null) =>
  v
    ? v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : []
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

/** A notice in the page's tones: warn (amber) or danger (red). */
function Notice({ tone, alert = false, children }: { tone: 'warn' | 'danger'; alert?: boolean; children: ReactNode }) {
  return (
    <p
      role={alert ? 'alert' : undefined}
      className={cx('flex animate-fade-up items-start gap-3 rounded-2xl border p-4 text-sm', tone === 'warn' ? 'border-warn/40 bg-warn-soft/60' : 'border-danger/40 bg-danger-soft/60')}
    >
      <CircleAlert aria-hidden className={cx('mt-0.5 h-4 w-4 shrink-0', tone === 'warn' ? 'text-warn' : 'text-danger')} />
      <span>{children}</span>
    </p>
  )
}

/**
 * Explore: search GitHub for open issues by language, then narrow them with view filters (only our database is re-queried).
 * Hero (level + plan loadout) → search console → live fetch progress → filters | results.
 */
export default function Explore() {
  const { me } = useMe()
  const { data: plan } = usePlan()
  const queryClient = useQueryClient()
  const [filters, setFilters] = useSearchFilters()
  const view = useViewParams()
  useRecordRecentFilters(view.viewQuery)
  const maxLangs = plan?.limits.maxLanguagesPerSearch ?? null
  const formRef = useRef<HTMLFormElement>(null)
  const resultsRef = useRef<HTMLElement>(null)
  const [drawer, setDrawer] = useState(false)
  const closeDrawer = useCallback(() => setDrawer(false), [])

  // Search form (starts from the URL, else the user's preferred languages)
  const [languages, setLanguages] = useState<string[]>(filters?.languages ?? (me?.preferredLangs ?? []).slice(0, maxLangs ?? 2))
  const [minStars, setMinStars] = useState(filters?.minStars ?? 100)
  const [topics, setTopics] = useState<string[]>(filters?.topics ?? [])

  // Until the player picks languages here (or opens a search link), the form follows their Settings languages:
  // filled in once the profile loads, and updated when they change them in Settings (this tab or another)
  const touched = useRef(Boolean(filters))
  const mine = useMemo(() => me?.preferredLangs ?? [], [me?.preferredLangs])
  useEffect(() => {
    if (touched.current || !me) return
    setLanguages(mine.slice(0, maxLangs ?? 2))
  }, [me, mine, maxLangs])
  const saveMine = useMutation({ mutationFn: (add: string[]) => updateMe({ preferredLangs: [...mine, ...add] }), onSuccess: (user) => queryClient.setQueryData(['me'], { user }) })

  const status = useQuery({
    queryKey: ['search-status', filters],
    queryFn: () => fetchSearchStatus(filters!),
    enabled: Boolean(filters),
    refetchInterval: (q) => (isRunning(q.state.data) ? 2000 : false),
  })

  // What running the current selection would cost: a status lookup is free and never starts a fetch
  const picked = useMemo<SearchFilters>(() => ({ languages, minStars, topics }), [languages, minStars, topics])
  const pickedStatus = useQuery({ queryKey: ['search-status', picked], queryFn: () => fetchSearchStatus(picked), enabled: languages.length > 0, staleTime: 30_000, retry: retryUnlessClientError })
  const limit = plan?.limits.freshFetchesPerDay ?? null
  const cost: SearchCost = { free: pickedStatus.data?.free, limit, left: limit === null || !plan ? null : Math.max(0, limit - plan.usage.freshFetches) }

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
  const feedParams = useMemo(() => {
    const q = new URLSearchParams(view.apiParams)
    q.set('size', String(PAGE_SIZE))
    return q
  }, [view.apiParams])
  const feed = useQuery({
    queryKey: ['feed', searchKey, feedParams.toString()],
    queryFn: () => fetchFeed(searchKey!, feedParams),
    enabled: Boolean(searchKey && s?.hasResults),
    placeholderData: keepPreviousData,
    refetchInterval: isRunning(s) ? 4000 : false, // early results refine while a fetch runs
  })

  // Claim slots: when they're all in use, cards say so instead of failing on click
  const claims = useQuery({ queryKey: ['claims'], queryFn: fetchClaims, staleTime: 30_000, retry: retryUnlessClientError })
  const claimsFull = claims.data && claims.data.limit !== null && claims.data.active >= claims.data.limit ? claims.data.limit : null

  const finished = s?.status === 'DONE' ? s.fetchedAt : null
  useEffect(() => {
    if (finished) {
      queryClient.invalidateQueries({ queryKey: ['feed', searchKey] })
      queryClient.invalidateQueries({ queryKey: ['plan'] })
    }
  }, [finished, searchKey, queryClient])

  function submit(e?: FormEvent, override?: Partial<SearchFilters>) {
    e?.preventDefault()
    const f: SearchFilters = { languages, minStars, topics, ...override }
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

  function goToPage(p: number) {
    view.setPage(p)
    resultsRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }

  const toggleLang = (lang: string) => {
    touched.current = true
    setLanguages((l) => (l.includes(lang) ? l.filter((x) => x !== lang) : maxLangs !== null && l.length >= maxLangs ? l : [...l, lang]))
  }
  const data = feed.data
  // A list is showing but the scan settings above no longer match it
  const sameSet = (x: string[], y: string[]) => x.length === y.length && x.every((v) => y.some((w) => w.toLowerCase() === v.toLowerCase()))
  const changed = Boolean(filters && s?.hasResults && (!sameSet(languages, filters.languages) || minStars !== filters.minStars || !sameSet(topics, filters.topics)))
  const activeCount = filterChips(view.viewQuery).length
  const refreshing = feed.isFetching && feed.isPlaceholderData

  return (
    <div className="space-y-8">
      {me && (
        <div className="pb-[clamp(1rem,4vw,3rem)]">
          <ExploreHero me={me} />
        </div>
      )}

      <MissionSearch
        changed={changed}
        cost={cost}
        formRef={formRef}
        plan={plan?.plan}
        mine={mine}
        onSaveMine={(add) => saveMine.mutate(add)}
        savingMine={saveMine.isPending}
        languages={languages}
        onToggleLang={toggleLang}
        maxLangs={maxLangs}
        minStars={minStars}
        setMinStars={setMinStars}
        topics={topics}
        setTopics={setTopics}
        onSubmit={submit}
        pending={run.isPending}
        onRefresh={filters && s?.hasResults && !isRunning(s) ? () => run.mutate({ f: filters, force: true }) : undefined}
      />

      <UpgradePrompt error={run.error} />
      {run.error && !(run.error instanceof ApiError && ['QUOTA_EXCEEDED', 'PLAN_LIMIT'].includes(run.error.code)) && (
        <Notice tone="danger" alert>
          {(run.error as Error).message}
        </Notice>
      )}
      {s && isRunning(s) && <SearchProgress status={s} />}
      {s?.status === 'FAILED' && (
        <Notice tone="danger" alert>
          {s.error ?? 'The fetch failed.'} {s.hasResults && 'Showing the previous results.'}
        </Notice>
      )}
      {run.data?.stale && <Notice tone="warn">You're out of fresh searches for today, so these are the latest shared results (from {new Date(run.data.fetchedAt!).toLocaleString()}).</Notice>}

      {!filters && <StartHere />}
      {filters && s?.status === 'NONE' && !run.isPending && <NotFetchedYet onSearch={() => submit()} disabled={languages.length === 0} />}

      {filters && s?.hasResults && (
        <section ref={resultsRef} aria-label="Results" className="!mt-[clamp(3rem,6vw,5rem)] scroll-mt-24 space-y-5">
          {data && (data.total > 0 || activeCount > 0) && (
            <ResultsBar view={view} total={data.total} userLevel={data.userLevel} fetchedAt={s.fetchedAt} truncated={data.truncated} activeCount={activeCount} onAllFilters={() => setDrawer(true)} />
          )}

          <ActiveFilters view={view} />

          {data && data.widenSuggestions.length > 0 && (
            // One slim line, at most two suggestions (the server lists the most helpful first)
            <div className="flex animate-fade-up flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-dashed border-warn/40 bg-warn-soft/30 px-4 py-2.5 text-xs" data-testid="widen">
              <span className="font-semibold">Only a few issues match. Try:</span>
              {data.widenSuggestions.slice(0, 2).map((w) => {
                const { text, icon: Icon } = WIDEN[w]
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => widen(w)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-warn/50 bg-surface px-2.5 py-0.5 font-semibold transition-colors hover:border-warn hover:text-warn"
                  >
                    <Icon aria-hidden className="h-3 w-3" />
                    {text}
                  </button>
                )
              })}
            </div>
          )}

          {!data && feed.isPending && (
            <ul className="space-y-4" aria-label="Loading issues…">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} as="li" className="h-64" />
              ))}
            </ul>
          )}

          {data && data.issues.length === 0 && data.widenSuggestions.length === 0 && (
            <div className="rounded-2xl border border-dashed border-line-strong p-6 text-center text-sm text-muted">
              {activeCount > 0 ? (
                <>
                  No issues match these filters.{' '}
                  <button type="button" onClick={view.clearView} className="font-semibold text-accent hover:underline">
                    Clear filters
                  </button>
                </>
              ) : (
                'No open issues at your level in this search yet. Try other languages or a smaller repo size.'
              )}
            </div>
          )}

          <ul className={cx('stagger space-y-3 transition-opacity', refreshing && 'opacity-60')} aria-busy={refreshing}>
            {data?.issues.map((issue, i) => (
              <IssueCard key={issue.id} issue={issue} index={Math.min(i, 8)} claimsFull={claimsFull} />
            ))}
          </ul>

          {data && data.total > 0 && <Pagination page={view.page} size={data.size} total={data.total} onPage={goToPage} />}
        </section>
      )}
      {drawer && <FiltersDrawer view={view} facets={data?.facets} userLevel={data?.userLevel ?? me?.level ?? 1} total={data?.total ?? null} onClose={closeDrawer} />}
    </div>
  )
}
