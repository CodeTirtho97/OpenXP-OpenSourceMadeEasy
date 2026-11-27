import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { claimCommit, fetchPrs, syncPrs, updatePr } from '../api/prs'
import { usePlan } from '../hooks/useMe'
import type { PullRequestSummary } from '../types/prs'
import { TIERS, TIER_LABEL, type Tier } from '../types/scoring'
import { ago } from '../utils/format'
import PointsBreakdownLine from './PointsBreakdownLine'
import UpgradePrompt from './UpgradePrompt'

const card = 'rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900'

function MergedPr({ pr }: { pr: PullRequestSummary }) {
  const queryClient = useQueryClient()
  const [bullet, setBullet] = useState(pr.resumeBullet ?? '')
  const [tier, setTier] = useState<Tier>('EASY')
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['prs'] })
    queryClient.invalidateQueries({ queryKey: ['me'] })
  }
  const saveBullet = useMutation({ mutationFn: () => updatePr(pr.id, { resumeBullet: bullet }), onSuccess: refresh })
  const chooseTier = useMutation({ mutationFn: () => updatePr(pr.id, { tier }), onSuccess: refresh })

  return (
    <li className={card} data-testid="merged-pr">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          {pr.repoFullName} · merged {ago(pr.mergedAt)}
        </span>
        <span className="flex gap-1">
          {!pr.verified && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">unverified</span>}
          {pr.isDocsOnly && <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">docs-only</span>}
        </span>
      </div>
      <a href={pr.url} target="_blank" rel="noreferrer" className="mt-1 block font-semibold hover:underline">
        {pr.commitSha ? `Commit ${pr.commitSha.slice(0, 7)}` : `#${pr.number}`} {pr.title}
      </a>
      <p className="mt-1">{pr.pointsBreakdown ? <PointsBreakdownLine points={pr.pointsAwarded} b={pr.pointsBreakdown} /> : <span className="text-xs text-slate-500">Scoring…</span>}</p>

      {pr.unclassified && !pr.tierChosen && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-indigo-50 p-2 text-xs dark:bg-indigo-900/20">
          <span>We didn't know this task's difficulty, so it was scored as Easy. Pick it once:</span>
          <select aria-label={`Difficulty of ${pr.title}`} value={tier} onChange={(e) => setTier(e.target.value as Tier)} className="rounded border border-slate-300 bg-white px-1 py-0.5 dark:border-slate-700 dark:bg-slate-900">
            {TIERS.map((t) => (
              <option key={t} value={t}>
                {TIER_LABEL[t]}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => chooseTier.mutate()} disabled={chooseTier.isPending} className="rounded bg-indigo-600 px-2 py-0.5 font-semibold text-white disabled:opacity-50">
            Set difficulty
          </button>
        </div>
      )}

      <label className="mt-3 block text-xs font-medium">
        Resume bullet
        <textarea value={bullet} onChange={(e) => setBullet(e.target.value)} maxLength={300} rows={2} className="mt-1 w-full rounded-md border border-slate-300 bg-white p-2 text-sm font-normal dark:border-slate-700 dark:bg-slate-950" />
      </label>
      <div className="mt-1 flex items-center gap-2 text-xs">
        <button type="button" onClick={() => saveBullet.mutate()} disabled={!bullet.trim() || bullet === pr.resumeBullet || saveBullet.isPending} className="rounded-md border border-slate-300 px-2 py-0.5 disabled:opacity-40 dark:border-slate-700">
          Save bullet
        </button>
        {saveBullet.isSuccess && <span className="text-emerald-600">Saved</span>}
      </div>
    </li>
  )
}

function CommitClaim() {
  const queryClient = useQueryClient()
  const [url, setUrl] = useState('')
  const claim = useMutation({
    mutationFn: () => claimCommit(url),
    onSuccess: () => {
      setUrl('')
      queryClient.invalidateQueries({ queryKey: ['prs'] })
      queryClient.invalidateQueries({ queryKey: ['me'] })
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (url.trim()) claim.mutate()
  }
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-slate-600 dark:text-slate-300">Merged by rebase or cherry-pick (no merged PR)?</summary>
      <form onSubmit={submit} className="mt-2 flex flex-wrap gap-2">
        <input aria-label="Commit link" placeholder="https://github.com/owner/repo/commit/abc1234" value={url} onChange={(e) => setUrl(e.target.value)} className="min-w-[18rem] grow rounded-md border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900" />
        <button type="submit" disabled={!url.trim() || claim.isPending} className="rounded-md bg-slate-900 px-3 py-1 font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-slate-900">
          Claim commit
        </button>
      </form>
      <p className="mt-1 text-xs text-slate-500">We check that you wrote it and that it's on the default branch. It's marked "unverified".</p>
      {claim.isError && (
        <p role="alert" className="mt-1 text-xs text-rose-600">
          {(claim.error as Error).message}
        </p>
      )}
      {claim.isSuccess && <p className="mt-1 text-xs text-emerald-600">Claimed. XP added.</p>}
    </details>
  )
}

/** Pull requests: sync, scores, resume bullets, exports (plan §13.2–13.3). */
export default function PullRequests() {
  const queryClient = useQueryClient()
  const { data: plan } = usePlan()
  const prs = useQuery({ queryKey: ['prs'], queryFn: fetchPrs })
  const sync = useMutation({
    mutationFn: syncPrs,
    onSuccess: () => ['prs', 'claims', 'me', 'plan', 'suggestions', 'progress'].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] })),
  })
  const merged = (prs.data?.prs ?? []).filter((p) => p.state === 'MERGED')
  const open = (prs.data?.prs ?? []).filter((p) => p.state === 'OPEN')
  const texAllowed = plan?.limits.resumeFormats.includes('tex') ?? false

  return (
    <section aria-labelledby="prs-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="prs-title" className="text-xl font-bold">
            Pull requests
          </h2>
          <p className="text-sm text-slate-500">{prs.data?.lastSyncAt ? `Last synced ${ago(prs.data.lastSyncAt)}` : 'Not synced yet'} · signing in syncs automatically</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button type="button" onClick={() => sync.mutate()} disabled={sync.isPending} className="rounded-md bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            {sync.isPending ? 'Syncing…' : 'Sync now'}
          </button>
          <a href="/api/export/resume.md" className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
            Export Markdown
          </a>
          {texAllowed ? (
            <a href="/api/export/resume.tex" className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
              Export LaTeX
            </a>
          ) : (
            <span className="rounded-md border border-dashed border-slate-300 px-3 py-1.5 text-slate-400 dark:border-slate-700" title="LaTeX export is a Pro feature">
              LaTeX (Pro)
            </span>
          )}
        </div>
      </div>

      <UpgradePrompt error={sync.error} />
      {sync.isError && !(sync.error as { code?: string }).code?.match(/QUOTA_EXCEEDED|PLAN_LIMIT/) && (
        <p role="alert" className="text-sm text-rose-600">
          {(sync.error as Error).message}
        </p>
      )}
      {sync.data && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-900/20 dark:text-emerald-200">
          {sync.data.merged.length === 0
            ? `Checked ${sync.data.checked} pull request${sync.data.checked === 1 ? '' : 's'}. Nothing new merged.`
            : `${sync.data.merged.length} new merge${sync.data.merged.length === 1 ? '' : 's'}: +${sync.data.merged.reduce((s, m) => s + m.points, 0)} XP.${sync.data.merged.some((m) => m.leveledUp) ? ` Level up! You're now Level ${sync.data.level}.` : ''}`}
        </p>
      )}

      {prs.data && prs.data.prs.length === 0 && (
        <p className="text-sm text-slate-600 dark:text-slate-300">No pull requests yet. Once you open a PR to someone else's repo, press "Sync now" (or sign in again) and it shows up here.</p>
      )}

      {merged.length > 0 && (
        <ul className="space-y-3">
          {merged.map((pr) => (
            <MergedPr key={pr.id} pr={pr} />
          ))}
        </ul>
      )}
      {open.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold">Open</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {open.map((pr) => (
              <li key={pr.id}>
                <a href={pr.url} target="_blank" rel="noreferrer" className="hover:underline">
                  {pr.repoFullName}#{pr.number} {pr.title}
                </a>
                {pr.reviewState === 'CHANGES_REQUESTED' && <span className="ml-2 text-xs text-amber-700">changes requested</span>}
                {pr.reviewState === 'APPROVED' && <span className="ml-2 text-xs text-emerald-700">approved</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <CommitClaim />
    </section>
  )
}
