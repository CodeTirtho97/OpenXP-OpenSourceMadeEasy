import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { deleteClaim, fetchClaims, moveClaim } from '../api/claims'
import TierBadge from '../components/TierBadge'
import UpgradePrompt from '../components/UpgradePrompt'
import PointsBreakdownLine from '../components/PointsBreakdownLine'
import PullRequests from '../components/PullRequests'
import { CLAIM_COLUMNS, MANUAL_STATES, type Claim, type ClaimState } from '../types/claims'
import { ago } from '../utils/format'

function ClaimCard({ claim }: { claim: Claim }) {
  const queryClient = useQueryClient()
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['claims'] })
    queryClient.invalidateQueries({ queryKey: ['suggestions'] })
  }
  const move = useMutation({ mutationFn: (to: ClaimState) => moveClaim(claim.id, to), onSuccess: refresh })
  const remove = useMutation({ mutationFn: () => deleteClaim(claim.id), onSuccess: refresh })
  const manual = MANUAL_STATES.includes(claim.state)
  const live = claim.live
  const warning = !live
    ? null
    : live.state === 'closed'
      ? 'The issue was closed.'
      : live.linkedPrAttempts > 0 && claim.state !== 'PR_OPEN' && claim.state !== 'CHANGES_REQUESTED'
        ? 'Someone else has an open PR for this issue.'
        : null

  return (
    <li className="rounded-lg border border-slate-200 bg-white p-3 text-sm dark:border-slate-800 dark:bg-slate-900" data-testid="claim">
      <p className="text-xs text-slate-500">{claim.issue.repoFullName}</p>
      <a href={claim.issue.url} target="_blank" rel="noreferrer" className="mt-0.5 block font-semibold hover:underline">
        #{claim.issue.number} {claim.issue.title}
      </a>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="rounded-full bg-indigo-600 px-2 py-0.5 font-semibold text-white">L{claim.locked.level}</span>
        <TierBadge tier={claim.locked.tier} />
        <span className="font-semibold text-indigo-700 dark:text-indigo-300" title="Locked when you claimed it">
          {claim.expectedPoints} XP
        </span>
      </div>
      <p className="mt-1 text-xs text-slate-500">since {ago(claim.history.at(-1)?.at ?? claim.updatedAt)}</p>
      {claim.pr && (
        <p className="mt-1 text-xs">
          <a href={claim.pr.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline dark:text-indigo-400">
            PR #{claim.pr.number}
          </a>
          {claim.pr.awarded && claim.pr.pointsBreakdown && (
            <>
              {' · '}
              <PointsBreakdownLine points={claim.pr.pointsAwarded} b={claim.pr.pointsBreakdown} />
            </>
          )}
        </p>
      )}
      {!live && <p className="mt-1 text-xs text-slate-500">No longer in search results; the GitHub link still works.</p>}
      {warning && (
        <p role="alert" className="mt-1 text-xs text-rose-600">
          {warning}
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        {manual ? (
          <label className="flex items-center gap-1">
            <span className="sr-only">Move {claim.issue.title} to</span>
            <select
              value={claim.state}
              onChange={(e) => move.mutate(e.target.value as ClaimState)}
              disabled={move.isPending}
              className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-900"
            >
              {MANUAL_STATES.map((s) => (
                <option key={s} value={s}>
                  {CLAIM_COLUMNS.find((c) => c.state === s)!.title}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span className="text-slate-500">Follows your PR automatically</span>
        )}
        <button
          type="button"
          onClick={() => {
            if (window.confirm(`Stop tracking "${claim.issue.title}"?`)) remove.mutate()
          }}
          className="ml-auto text-slate-500 hover:text-rose-600"
        >
          Remove
        </button>
      </div>
      <UpgradePrompt error={move.error} />
    </li>
  )
}

/** Kanban board of everything you track (plan §11.6 `/tracker`). */
export default function Tracker() {
  const { data, isPending, error } = useQuery({ queryKey: ['claims'], queryFn: fetchClaims })

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Tracker</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">Every issue you saved or claimed, from first comment to merged PR.</p>
        </div>
        {data && (
          <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="active">
            Working on {data.active}
            {data.limit !== null && ` of ${data.limit}`} {data.limit !== null ? 'allowed' : ''}
          </p>
        )}
      </header>

      {isPending && <p className="text-slate-500">Loading…</p>}
      {error && (
        <p role="alert" className="text-rose-600">
          Couldn't load your tracker.
        </p>
      )}
      {data && data.claims.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-slate-600 dark:text-slate-300">Nothing tracked yet. Claim or save an issue on Explore and it shows up here.</p>
          <Link to="/explore" className="mt-3 inline-block rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700">
            Explore issues
          </Link>
        </div>
      )}

      {data && data.claims.length > 0 && (
        <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-4 xl:grid-cols-7">
          {CLAIM_COLUMNS.map((col) => {
            const items = data.claims.filter((c) => c.state === col.state)
            return (
              <section key={col.state} aria-labelledby={`col-${col.state}`} className="min-w-[14rem] rounded-xl bg-slate-100 p-3 dark:bg-slate-900/50">
                <h2 id={`col-${col.state}`} className="flex items-baseline justify-between text-sm font-bold">
                  {col.title}
                  <span className="text-xs font-normal text-slate-500">{items.length}</span>
                </h2>
                <p className="text-xs text-slate-500">{col.hint}</p>
                <ul className="mt-3 space-y-2">
                  {items.map((c) => (
                    <ClaimCard key={c.id} claim={c} />
                  ))}
                </ul>
                {!MANUAL_STATES.includes(col.state) && items.length === 0 && <p className="mt-3 text-xs text-slate-400">Moves here automatically when you sync your PRs.</p>}
              </section>
            )
          })}
        </div>
      )}

      <PullRequests />
    </div>
  )
}
