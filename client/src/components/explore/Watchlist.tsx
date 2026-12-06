import { useEffect, useState, type FormEvent } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, X } from 'lucide-react'
import { fetchClaims } from '../../api/claims'
import { ApiError, apiFetch, retryUnlessClientError } from '../../api/client'
import { fetchFeed } from '../../api/feed'
import { fetchWatchList, refreshWatched, unwatchRepo, watchRepo } from '../../api/watch'
import IssueCard from './IssueCard'
import Pagination from './Pagination'
import UpgradePrompt from '../plans/UpgradePrompt'
import Skeleton from '../dashboard/Skeleton'
import { buttonClass } from '../ui/buttonClass'
import type { SearchStatus } from '../../types/search'

const PAGE_SIZE = 20
const isRunning = (s?: SearchStatus) => s?.status === 'PENDING' || s?.status === 'RUNNING'

/** Watchlist (a tab of Explore): the open issues of the repos you follow, in one list (a project you know, instead of a language you search). */
export default function Watchlist() {
  const queryClient = useQueryClient()
  const [input, setInput] = useState('')
  const [page, setPage] = useState(1)

  const list = useQuery({ queryKey: ['watch'], queryFn: fetchWatchList })
  const repos = list.data?.repos ?? []
  const searchKey = list.data?.searchKey

  const status = useQuery({
    queryKey: ['watch-status', searchKey],
    queryFn: () => apiFetch<SearchStatus>(`/api/search/${encodeURIComponent(searchKey!)}/status`),
    enabled: Boolean(searchKey),
    refetchInterval: (q) => (isRunning(q.state.data) ? 2000 : false),
  })
  const refresh = useMutation({
    mutationFn: (force: boolean) => refreshWatched(force),
    onSuccess: (s) => {
      queryClient.setQueryData(['watch-status', searchKey], s)
      queryClient.invalidateQueries({ queryKey: ['plan'] })
    },
  })
  const s = status.data
  const running = isRunning(s)

  // Opening the page brings the list up to date (free when the last fetch is still fresh)
  const stale = Boolean(s && !running && s.status !== 'FAILED' && !s.free)
  useEffect(() => {
    if (repos.length > 0 && stale && !refresh.isPending && !refresh.isError) refresh.mutate(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repos.length, stale])

  const add = useMutation({
    mutationFn: watchRepo,
    onSuccess: (data) => {
      setInput('')
      queryClient.setQueryData(['watch'], data)
      refresh.reset()
      queryClient.invalidateQueries({ queryKey: ['watch-status'] })
    },
  })
  const remove = useMutation({
    mutationFn: unwatchRepo,
    onSuccess: (data) => {
      queryClient.setQueryData(['watch'], data)
      queryClient.invalidateQueries({ queryKey: ['feed', data.searchKey] })
    },
  })

  const feed = useQuery({
    queryKey: ['feed', searchKey, 'watch', page],
    // minHealth=0: a repo you chose on purpose is never hidden for its health
    queryFn: () => fetchFeed(searchKey!, new URLSearchParams({ minHealth: '0', sort: 'newest', dir: 'desc', size: String(PAGE_SIZE), page: String(page) })),
    enabled: Boolean(searchKey && s?.hasResults && !running && repos.length > 0),
    placeholderData: keepPreviousData,
  })
  const finished = s?.status === 'DONE' ? s.fetchedAt : null
  useEffect(() => {
    if (finished) queryClient.invalidateQueries({ queryKey: ['feed', searchKey] })
  }, [finished, searchKey, queryClient])

  const claims = useQuery({ queryKey: ['claims'], queryFn: fetchClaims, staleTime: 30_000, retry: retryUnlessClientError })
  const claimsFull = claims.data && claims.data.limit !== null && claims.data.active >= claims.data.limit ? claims.data.limit : null

  function submit(e: FormEvent) {
    e.preventDefault()
    if (input.trim()) add.mutate(input.trim())
  }
  const limit = list.data?.limit ?? null
  const full = limit !== null && repos.length >= limit
  const data = feed.data
  const error = add.error ?? refresh.error
  const plainError = error && !(error instanceof ApiError && ['QUOTA_EXCEEDED', 'PLAN_LIMIT'].includes(error.code)) ? (error as Error).message : null

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">Follow the projects you want to contribute to. Their open issues show up here together, newest first.</p>

      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="owner/name or a GitHub link"
          aria-label="Repo to watch"
          disabled={full}
          className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm"
        />
        <button type="submit" disabled={add.isPending || full || !input.trim()} className={buttonClass('primary', 'md')}>
          <Plus aria-hidden className="h-4 w-4" /> Watch
        </button>
        <span className="text-xs text-muted">{limit === null ? `${repos.length} watched` : `${repos.length} of ${limit} watched`}</span>
      </form>

      <UpgradePrompt error={error} />
      {plainError && (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger-soft/60 p-3 text-sm">
          {plainError}
        </p>
      )}

      {repos.length > 0 && (
        <ul className="flex max-h-28 flex-wrap gap-2 overflow-y-auto" aria-label="Watched repos">
          {repos.map((r) => (
            <li key={r} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface py-1 pl-3 pr-1 text-xs font-semibold">
              {r}
              <button type="button" aria-label={`Stop watching ${r}`} onClick={() => remove.mutate(r)} className="rounded-full p-1 text-muted hover:text-danger">
                <X aria-hidden className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {list.isSuccess && repos.length === 0 && (
        <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted">
          You aren't watching any repos yet. Add one above, for example <strong className="text-fg">open-telemetry/opentelemetry-python</strong>.
        </p>
      )}

      {repos.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
          {running ? <span>Fetching issues from GitHub…</span> : s?.fetchedAt ? <span>Updated {new Date(s.fetchedAt).toLocaleString()}</span> : null}
          {s?.status === 'FAILED' && <span className="text-danger">{s.error}</span>}
          <button type="button" onClick={() => refresh.mutate(true)} disabled={running || refresh.isPending} className="inline-flex items-center gap-1 font-semibold text-accent hover:underline disabled:opacity-50">
            <RefreshCw aria-hidden className="h-3 w-3" /> Refresh
          </button>
        </div>
      )}

      {repos.length > 0 && (running || (feed.isPending && s?.hasResults)) && (
        <ul className="space-y-4" aria-label="Loading issues…">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} as="li" className="h-64" />
          ))}
        </ul>
      )}

      {data && !running && data.total === 0 && <p className="text-sm text-muted">No open, unclaimed issues in these repos at your level right now.</p>}

      {data && !running && (
        <ul className="stagger space-y-3">
          {data.issues.map((issue, i) => (
            <IssueCard key={issue.id} issue={issue} index={Math.min(i, 8)} claimsFull={claimsFull} />
          ))}
        </ul>
      )}
      {data && !running && data.total > 0 && <Pagination page={page} size={data.size} total={data.total} onPage={setPage} />}
    </div>
  )
}
