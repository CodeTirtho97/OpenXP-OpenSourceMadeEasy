import { useMutation, type UseQueryResult } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowRight, ArrowUpRight, CircleDot, GitMerge, Hourglass, Loader2, RefreshCw, ShieldAlert, Wrench } from 'lucide-react'
import { ApiError } from '../../api/client'
import { syncPrs } from '../../api/prs'
import type { PrsList, PullRequestSummary } from '../../types/prs'
import { cx } from '../../utils/cx'
import { ago, plural } from '../../utils/format'
import UpgradePrompt from '../plans/UpgradePrompt'
import AnimatedSvg from '../ui/AnimatedSvg'
import { buttonClass } from '../ui/buttonClass'
import XpTag from '../ui/XpTag'
import Skeleton from './Skeleton'

const SHOWN = 6
const LIMIT_CODES = ['QUOTA_EXCEEDED', 'PLAN_LIMIT'] // UpgradePrompt explains these

/** The XP column of a merge: its points, or why it has none yet. */
function Award({ pr }: { pr: PullRequestSummary }) {
  if (pr.unclassified && !pr.tierChosen)
    return (
      <Link to="/tracker?tab=finished" className="inline-flex items-center gap-1 rounded-md bg-warn-soft px-1.5 py-0.5 text-xs font-semibold text-warn hover:underline">
        <Wrench aria-hidden className="h-3 w-3" /> Pick difficulty
      </Link>
    )
  if (pr.awarded || pr.pointsAwarded > 0) return <XpTag points={pr.pointsAwarded} />
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs text-muted">
      <Hourglass aria-hidden className="h-3 w-3" /> Scoring…
    </span>
  )
}

/** A quiet "|" between details on a line */
const Bar = () => (
  <span aria-hidden className="text-line-strong">
    |
  </span>
)

/** Empty state art: a branch merging into main, on a loop. */
function MergeArt() {
  const branch = 'M30 70 C 60 70, 60 30, 100 30 L 140 30 C 180 30, 180 70, 210 70'
  return (
    <AnimatedSvg viewBox="0 0 240 100" className="h-24 w-full max-w-60 shrink-0">
      <line x1="10" y1="70" x2="230" y2="70" strokeWidth="3" strokeLinecap="round" className="stroke-line-strong" />
      <path d={branch} fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray="8 5" className="animate-dash stroke-warn" />
      {[30, 210].map((x) => (
        <circle key={x} cx={x} cy="70" r="7" strokeWidth="2.5" className="fill-surface stroke-line-strong" />
      ))}
      <circle r="5" className="fill-accent">
        <animateMotion dur="3s" repeatCount="indefinite" path={branch} />
      </circle>
      <circle cx="210" cy="70" r="7" className="fill-success/40">
        <animate attributeName="r" values="7;18;7" dur="3s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0;0;0.8;0" keyTimes="0;0.85;0.9;1" dur="3s" repeatCount="indefinite" />
      </circle>
    </AnimatedSvg>
  )
}

/**
 * The merge log: your latest merged PRs on a timeline with the XP each earned, newest first.
 * Merges since your last visit are marked "new". Sync pulls in fresh merges (uses a daily sync).
 */
export default function RecentMerges({ prs, newSince, syncing }: { prs: UseQueryResult<PrsList>; newSince: string | null; syncing: boolean }) {
  const sync = useMutation({ mutationFn: syncPrs })
  const all = prs.data?.prs ?? []
  const merged = all.filter((p) => p.state === 'MERGED').sort((a, b) => Date.parse(b.mergedAt ?? '') - Date.parse(a.mergedAt ?? ''))
  const open = all.filter((p) => p.state === 'OPEN').length
  const shown = merged.slice(0, SHOWN)
  const lastSync = prs.data?.lastSyncAt ?? null
  const busy = syncing || sync.isPending
  const isNew = (pr: PullRequestSummary) => newSince !== null && pr.mergedAt !== null && Date.parse(pr.mergedAt) > Date.parse(newSince)

  return (
    <section aria-labelledby="merges-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// merge log</p>
          <h2 id="merges-title" className="mt-2 text-3xl font-bold tracking-tight">
            Recent <span className="text-success">merges</span>
          </h2>
          <p className="mt-1 text-sm text-muted">
            {busy ? 'Checking GitHub for new merges…' : lastSync ? `Last synced ${ago(lastSync)}` : 'Not synced yet'} | auto-syncs every time you sign in
          </p>
        </div>
        <button type="button" onClick={() => sync.mutate()} disabled={busy} className={buttonClass('secondary', 'sm', 'group')}>
          {busy ? <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw aria-hidden className="h-3.5 w-3.5 transition-transform duration-500 group-hover:rotate-180" />}
          {busy ? 'Syncing…' : 'Sync now'}
        </button>
      </div>

      {/* Takes no space until there's a sync result to show */}
      <div className="mt-4 space-y-2 empty:mt-0" aria-live="polite">
        <UpgradePrompt error={sync.error} />
        {sync.isError && !(sync.error instanceof ApiError && LIMIT_CODES.includes(sync.error.code)) && (
          <p role="alert" className="text-sm text-danger">
            Couldn't sync: {(sync.error as Error).message}
          </p>
        )}
        {sync.isSuccess && (
          <p role="status" className="inline-flex animate-fade-up items-center gap-1.5 text-sm font-semibold text-success">
            <GitMerge aria-hidden className="h-4 w-4" />
            {sync.data.merged.length ? `Synced: ${plural(sync.data.merged.length, 'new merge')}, +${sync.data.merged.reduce((t, m) => t + m.points, 0)} XP` : 'Up to date. No new merges.'}
          </p>
        )}
      </div>

      {prs.isPending && (
        <ul className="mt-6 space-y-3" aria-label="Loading your merges…">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} as="li" className="h-16" />
          ))}
        </ul>
      )}

      {prs.isError && (
        <p role="alert" className="mt-6 flex items-center gap-2 text-sm text-danger">
          <ShieldAlert aria-hidden className="h-4 w-4" /> Couldn't load your pull requests.
          <button type="button" onClick={() => prs.refetch()} className="font-semibold underline">
            Try again
          </button>
        </p>
      )}

      {prs.data && merged.length === 0 && (
        <div className="mt-6 flex flex-col items-center gap-x-10 gap-y-4 rounded-2xl border border-dashed border-line-strong px-6 py-6 text-center sm:flex-row sm:text-left">
          <MergeArt />
          <div>
            <p className="font-semibold">{busy ? 'Looking for your merged pull requests…' : 'No merged pull requests yet'}</p>
            <p className="mt-1 max-w-md text-sm text-muted">When a pull request of yours is merged, it lands here with the XP it earned. Merges made before you joined count too, after a sync.</p>
            {open > 0 && (
              <Link to="/tracker" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
                <CircleDot aria-hidden className="h-4 w-4" /> {plural(open, 'open pull request')} in review
              </Link>
            )}
          </div>
        </div>
      )}

      {shown.length > 0 && (
        <>
          <ol className="relative mt-6">
            {/* The spine draws itself down */}
            <span aria-hidden className="absolute top-2 bottom-2 left-[15px] w-0.5 origin-top animate-grow-down rounded-full bg-linear-to-b from-success via-line-strong to-transparent" />
            {shown.map((pr, i) => {
              const fresh = isNew(pr)
              return (
                <li key={pr.id} className="group relative flex animate-fade-up gap-4 py-2.5" style={{ animationDelay: `${120 + i * 80}ms` }} data-testid="recent-merge">
                  <span className="relative z-10 mt-1 grid h-8 w-8 shrink-0 place-items-center">
                    {fresh && <span aria-hidden className="absolute inset-0 animate-pulse-ring rounded-full bg-success/40" />}
                    <span
                      className={cx(
                        'relative grid h-8 w-8 place-items-center rounded-full border-2 bg-surface transition-transform duration-200 group-hover:scale-110',
                        fresh ? 'border-success text-success' : 'border-line-strong text-muted group-hover:border-success group-hover:text-success',
                      )}
                    >
                      <GitMerge aria-hidden className="h-4 w-4" />
                    </span>
                  </span>
                  <div className="min-w-0 flex-1 rounded-xl border border-transparent px-3 py-2 transition-colors group-hover:border-line group-hover:bg-surface/70">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                      <a href={pr.url} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-start gap-1 font-semibold leading-snug hover:text-accent">
                        <span className="break-words">{pr.title}</span>
                        <ArrowUpRight aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted opacity-0 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                      </a>
                      <Award pr={pr} />
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-muted">
                      <span>{pr.repoFullName}</span>
                      <Bar />
                      <span>{pr.commitSha ? `commit ${pr.commitSha.slice(0, 7)}` : `#${pr.number}`}</span>
                      <Bar />
                      <span>merged {ago(pr.mergedAt)}</span>
                      {fresh && <span className="rounded bg-success-soft px-1.5 py-px font-sans text-[10px] font-bold tracking-wider text-success uppercase">New</span>}
                      {!pr.verified && <span className="rounded bg-warn-soft px-1.5 py-px font-sans text-[10px] font-semibold text-warn">unverified</span>}
                      {pr.isDocsOnly && <span className="rounded bg-surface-2 px-1.5 py-px font-sans text-[10px] font-semibold">docs</span>}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
          <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 pl-12 text-sm">
            <Link to="/tracker?tab=finished" className="group inline-flex items-center gap-1 font-semibold text-accent hover:underline">
              {merged.length > SHOWN ? `All ${merged.length} merges in Tracker` : 'Open Tracker'}
              <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            {open > 0 && (
              <Link to="/tracker" className="inline-flex items-center gap-1.5 text-muted hover:text-accent">
                <CircleDot aria-hidden className="h-3.5 w-3.5 text-warn" /> {plural(open, 'open pull request')} in review
              </Link>
            )}
          </p>
        </>
      )}
    </section>
  )
}
