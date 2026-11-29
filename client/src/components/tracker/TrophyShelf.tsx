import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Download, FileText, GitCommitHorizontal, Wrench } from 'lucide-react'
import { claimCommit, updatePr } from '../../api/prs'
import type { PullRequestSummary } from '../../types/prs'
import { TIERS, TIER_LABEL, type Tier } from '../../types/scoring'
import { cx } from '../../utils/cx'
import { ago } from '../../utils/format'
import PointsBreakdownLine from '../scoring/PointsBreakdownLine'
import { buttonClass } from '../ui/buttonClass'
import { fieldClass } from '../ui/fieldClass'
import XpTag from '../ui/XpTag'
import { EmptyPodiumArt, TrophyCup } from './art'

function useRefreshPrs() {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: ['prs'] })
    queryClient.invalidateQueries({ queryKey: ['me'] })
  }
}

/** Unknown difficulty: scored as Easy until the player picks the real one (once). */
function PickDifficulty({ pr }: { pr: PullRequestSummary }) {
  const refresh = useRefreshPrs()
  const [tier, setTier] = useState<Tier>('EASY')
  const choose = useMutation({ mutationFn: () => updatePr(pr.id, { tier }), onSuccess: refresh })
  return (
    <div className="mt-3 rounded-xl bg-warn-soft/60 p-3 text-xs">
      <p className="flex items-center gap-1.5 font-semibold text-warn">
        <Wrench aria-hidden className="h-3.5 w-3.5" /> Scored as Easy. How hard was it?
      </p>
      <div className="mt-2 flex items-center gap-2">
        <select aria-label={`Difficulty of ${pr.title}`} value={tier} onChange={(e) => setTier(e.target.value as Tier)} className={cx(fieldClass, 'py-1 text-xs')}>
          {TIERS.map((t) => (
            <option key={t} value={t}>
              {TIER_LABEL[t]}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => choose.mutate()} disabled={choose.isPending} className={buttonClass('primary', 'sm')}>
          Set difficulty
        </button>
      </div>
    </div>
  )
}

/** The line this PR adds to your resume export, edited in place. */
function ResumeLine({ pr }: { pr: PullRequestSummary }) {
  const refresh = useRefreshPrs()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(pr.resumeBullet ?? '')
  const save = useMutation({ mutationFn: () => updatePr(pr.id, { resumeBullet: text }), onSuccess: refresh })
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-accent">
        <FileText aria-hidden className="h-3.5 w-3.5" /> Resume line
      </button>
    )
  return (
    <div className="mt-1 w-full animate-fade-in">
      <label className="block text-xs font-semibold">
        Resume line
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={300} rows={3} className={cx(fieldClass, 'mt-1 w-full text-sm font-normal')} />
      </label>
      <div className="mt-1.5 flex items-center gap-2 text-xs">
        <button type="button" onClick={() => save.mutate()} disabled={!text.trim() || text === pr.resumeBullet || save.isPending} className={buttonClass('primary', 'sm')}>
          Save
        </button>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass('ghost', 'sm')}>
          Close
        </button>
        {save.isSuccess && <span className="font-semibold text-success">Saved</span>}
      </div>
    </div>
  )
}

/** One trophy on the shelf: the cup with its XP, the PR, and how it scored. */
function Trophy({ pr, i }: { pr: PullRequestSummary; i: number }) {
  return (
    <li className="group flex animate-fade-up flex-col border-b-4 border-line-strong pb-4" style={{ animationDelay: `${i * 70}ms` }} data-testid="trophy">
      <div className="flex items-end justify-between gap-3">
        <TrophyCup className="transition-transform duration-300 group-hover:-translate-y-1 group-hover:rotate-[-4deg]" />
        <span className="flex flex-wrap justify-end gap-1">
          {!pr.verified && <span className="rounded bg-warn-soft px-1.5 py-px text-[10px] font-semibold text-warn">unverified</span>}
          {pr.isDocsOnly && <span className="rounded bg-surface-2 px-1.5 py-px text-[10px] font-semibold">docs</span>}
          {pr.awarded || pr.pointsAwarded > 0 ? <XpTag points={pr.pointsAwarded} /> : <span className="font-mono text-xs text-muted">Scoring…</span>}
        </span>
      </div>
      <a href={pr.url} target="_blank" rel="noreferrer" className="group/t mt-3 inline-flex items-start gap-1 font-semibold leading-snug hover:text-accent">
        <span className="break-words">
          {pr.commitSha ? `Commit ${pr.commitSha.slice(0, 7)}` : `#${pr.number}`} {pr.title}
        </span>
        <ArrowUpRight aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted opacity-0 transition-all group-hover/t:opacity-100" />
      </a>
      <p className="mt-1 font-mono text-[11px] text-muted">
        {pr.repoFullName} <span className="text-line-strong">|</span> merged {ago(pr.mergedAt)}
      </p>
      {pr.pointsBreakdown && (
        <p className="mt-2">
          <PointsBreakdownLine points={pr.pointsAwarded} b={pr.pointsBreakdown} />
        </p>
      )}
      {pr.unclassified && !pr.tierChosen && <PickDifficulty pr={pr} />}
      <div className="mt-auto flex flex-wrap pt-3">
        <ResumeLine pr={pr} />
      </div>
    </li>
  )
}

/** For work merged by rebase or cherry-pick: no merged PR, so the player points at the commit instead. */
function AddCommit() {
  const refresh = useRefreshPrs()
  const [url, setUrl] = useState('')
  const claim = useMutation({
    mutationFn: () => claimCommit(url),
    onSuccess: () => {
      setUrl('')
      refresh()
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (url.trim()) claim.mutate()
  }
  return (
    <details className="group/d text-sm">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-muted hover:text-accent">
        <GitCommitHorizontal aria-hidden className="h-4 w-4" /> Merged without a PR? Add the commit
      </summary>
      <form onSubmit={submit} className="mt-3 flex flex-wrap gap-2">
        <input aria-label="Commit link" placeholder="https://github.com/owner/repo/commit/abc1234" value={url} onChange={(e) => setUrl(e.target.value)} className={cx(fieldClass, 'min-w-[18rem] grow font-mono text-xs')} />
        <button type="submit" disabled={!url.trim() || claim.isPending} className={buttonClass('primary', 'md')}>
          Add commit
        </button>
      </form>
      <p className="mt-1.5 text-xs text-muted">We check you wrote it and it's on the main branch. It shows as "unverified".</p>
      {claim.isError && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {(claim.error as Error).message}
        </p>
      )}
      {claim.isSuccess && <p className="mt-1 text-xs font-semibold text-success">Added. XP is in.</p>}
    </details>
  )
}

/** The Finished tab: every merged PR as a trophy, plus the resume export. */
export default function TrophyShelf({ merged }: { merged: PullRequestSummary[] }) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <AddCommit />
        {merged.length > 0 && (
          <p className="flex items-center gap-2 text-sm">
            <Download aria-hidden className="h-4 w-4 text-muted" />
            <span className="text-muted">Resume:</span>
            <a href="/api/export/resume.md" className="font-semibold text-accent hover:underline">
              Markdown
            </a>
            <span aria-hidden className="text-line-strong">
              |
            </span>
            <a href="/api/export/resume.tex" className="font-semibold text-accent hover:underline">
              LaTeX
            </a>
          </p>
        )}
      </div>

      {merged.length === 0 ? (
        <div className="mt-10 flex flex-col items-center text-center" data-testid="empty-finished">
          <EmptyPodiumArt />
          <p className="mt-4 text-lg font-semibold">No trophies yet</p>
          <p className="mt-1 max-w-sm text-sm text-muted">The podium is set. Each merged PR takes its place here with the XP it won.</p>
        </div>
      ) : (
        <ul className="mt-8 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {merged.map((pr, i) => (
            <Trophy key={pr.id} pr={pr} i={i} />
          ))}
        </ul>
      )}
    </div>
  )
}
