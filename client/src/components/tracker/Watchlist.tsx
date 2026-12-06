import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleDot, GitMerge, GitPullRequestClosed, GitPullRequestDraft, Plus, RefreshCw, X, type LucideProps } from 'lucide-react'
import type { ComponentType } from 'react'
import { deleteClaim, fetchClaims, moveClaim } from '../../api/claims'
import { ApiError } from '../../api/client'
import { fetchWatchList, refreshWatchList, unwatchPr, watchPr, type WatchedPr, type WatchedPrState } from '../../api/watch'
import { cx } from '../../utils/cx'
import { ago } from '../../utils/format'
import { buttonClass } from '../ui/buttonClass'
import { fieldClass } from '../ui/fieldClass'
import UpgradePrompt from '../plans/UpgradePrompt'

const STATE: Record<WatchedPrState, { label: string; tone: string; icon: ComponentType<LucideProps> }> = {
  OPEN: { label: 'Open', tone: 'text-accent', icon: CircleDot },
  DRAFT: { label: 'Draft', tone: 'text-muted', icon: GitPullRequestDraft },
  MERGED: { label: 'Merged', tone: 'text-success', icon: GitMerge },
  CLOSED: { label: 'Closed', tone: 'text-danger', icon: GitPullRequestClosed },
}

function PrRow({ pr, onRemove }: { pr: WatchedPr; onRemove: () => void }) {
  const s = STATE[pr.state]
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface px-4 py-3 text-sm" data-testid="watched-pr">
      <span className={cx('inline-flex items-center gap-1.5 text-xs font-semibold', pr.unavailable ? 'text-warn' : s.tone)}>
        <s.icon aria-hidden className="h-4 w-4" />
        {pr.unavailable ? 'Not found' : s.label}
      </span>
      {pr.tracked && <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold text-muted">Already tracked</span>}
      <a href={pr.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-semibold hover:text-accent">
        {pr.title}
      </a>
      <span className="font-mono text-[11px] text-muted">
        {pr.repoFullName}#{pr.number}
        {pr.author && <> | by {pr.author}</>}
        {pr.prUpdatedAt && <> | updated {ago(pr.prUpdatedAt)}</>}
        {pr.comments > 0 && <> | {pr.comments} comments</>}
      </span>
      <button type="button" aria-label={`Stop watching ${pr.repoFullName}#${pr.number}`} onClick={onRemove} className="rounded-full p-1 text-muted hover:text-danger">
        <X aria-hidden className="h-3.5 w-3.5" />
      </button>
    </li>
  )
}

/**
 * Watchlist (a tab of the Tracker): the issues you saved for later, plus any pull request you paste in. Pull requests
 * are re-checked on GitHub when the tab opens (the server skips ones checked a few minutes ago).
 */
export default function Watchlist() {
  const queryClient = useQueryClient()
  const [link, setLink] = useState('')
  const watch = useQuery({ queryKey: ['watch'], queryFn: fetchWatchList })
  const claims = useQuery({ queryKey: ['claims'], queryFn: fetchClaims })
  const saved = (claims.data?.claims ?? []).filter((c) => c.state === 'WATCHING')

  const refresh = useMutation({
    mutationFn: (force: boolean) => refreshWatchList(force),
    onSuccess: (data) => queryClient.setQueryData(['watch'], { prs: data.prs, limit: data.limit }),
  })
  const { mutate: runRefresh } = refresh
  useEffect(() => runRefresh(false), [runRefresh])

  const add = useMutation({
    mutationFn: watchPr,
    onSuccess: (data) => {
      setLink('')
      queryClient.setQueryData(['watch'], data)
    },
  })
  const remove = useMutation({ mutationFn: unwatchPr, onSuccess: (data) => queryClient.setQueryData(['watch'], data) })
  const race = useMutation({ mutationFn: (id: string) => moveClaim(id, 'COMMENTED'), onSettled: () => queryClient.invalidateQueries({ queryKey: ['claims'] }) })
  const unsave = useMutation({ mutationFn: deleteClaim, onSettled: () => queryClient.invalidateQueries({ queryKey: ['claims'] }) })

  const prs = watch.data?.prs ?? []
  const limit = watch.data?.limit ?? null
  const full = limit !== null && prs.length >= limit
  const error = add.error ?? race.error ?? refresh.error
  const plainError = error && !(error instanceof ApiError && ['QUOTA_EXCEEDED', 'PLAN_LIMIT'].includes(error.code)) ? (error as Error).message : null

  function submit(e: FormEvent) {
    e.preventDefault()
    if (link.trim()) add.mutate(link.trim())
  }

  return (
    <div className="space-y-8">
      <section aria-label="Watched pull requests" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Pull requests</h2>
          <span className="text-xs text-muted">{limit === null ? `${prs.length} watched` : `${prs.length} of ${limit} watched`}</span>
        </div>
        <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Paste a pull request link, like github.com/owner/repo/pull/123"
            aria-label="Pull request link"
            disabled={full}
            className={cx(fieldClass, 'min-w-0 flex-1')}
          />
          <button type="submit" disabled={add.isPending || full || !link.trim()} className={buttonClass('primary', 'md')}>
            <Plus aria-hidden className="h-4 w-4" /> Watch
          </button>
          <button type="button" onClick={() => refresh.mutate(true)} disabled={refresh.isPending || prs.length === 0} className={buttonClass('ghost', 'md')}>
            <RefreshCw aria-hidden className={cx('h-4 w-4', refresh.isPending && 'animate-spin')} /> Refresh
          </button>
        </form>
        <UpgradePrompt error={error} />
        {plainError && (
          <p role="alert" className="rounded-xl border border-danger/40 bg-danger-soft/60 p-3 text-sm">
            {plainError}
          </p>
        )}
        {watch.isSuccess && prs.length === 0 && (
          <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">
            No pull requests yet. Paste a link above to follow one: its state (open, draft, merged or closed) is checked on GitHub each time you open this tab.
          </p>
        )}
        {prs.length > 0 && (
          <ul className="max-h-[28rem] space-y-2 overflow-y-auto" aria-label="Watched pull requests">
            {prs.map((pr) => (
              <PrRow key={pr.id} pr={pr} onRemove={() => remove.mutate(pr.id)} />
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Saved issues" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Saved issues</h2>
          <span className="text-xs text-muted">Press Save on any issue in Explore to add it here</span>
        </div>
        {claims.isSuccess && saved.length === 0 && <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">No saved issues yet.</p>}
        {saved.length > 0 && (
          <ul className="max-h-[28rem] space-y-2 overflow-y-auto">
            {saved.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface px-4 py-3 text-sm" data-testid="saved-issue">
                <a href={c.issue.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-semibold hover:text-accent">
                  {c.issue.title}
                </a>
                <span className="font-mono text-[11px] text-muted">
                  {c.issue.repoFullName}#{c.issue.number} | L{c.locked.level} | {c.expectedPoints} XP
                  {c.live?.state === 'closed' && <> | closed</>}
                  {c.live?.isAssigned && <> | assigned to someone</>}
                </span>
                <button type="button" onClick={() => race.mutate(c.id)} disabled={race.isPending} className={buttonClass('secondary', 'sm')}>
                  Start racing
                </button>
                <button type="button" aria-label={`Remove ${c.issue.title} from saved`} onClick={() => unsave.mutate(c.id)} className="rounded-full p-1 text-muted hover:text-danger">
                  <X aria-hidden className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
