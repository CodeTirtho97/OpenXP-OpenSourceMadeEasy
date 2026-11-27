import { useMutation } from '@tanstack/react-query'
import { recheckIssue } from '../api/feed'
import type { FeedIssue } from '../types/feed'
import { ago, duration, plural } from '../utils/format'
import TierBadge from './TierBadge'

const STALE_AFTER_HOURS = 24
const chip = 'rounded-full border border-slate-300 px-2 py-0.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300'
const yesNo = (ok: boolean, label: string) => (
  <span className={ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}>
    {label} {ok ? '✓' : '✗'}
  </span>
)

/** One issue in the feed (plan §11.6). Opening it re-checks the issue live on GitHub. */
export default function IssueCard({ issue }: { issue: FeedIssue }) {
  const recheck = useMutation({ mutationFn: () => recheckIssue(issue.id) })
  const live = recheck.data
  const isAssigned = live?.isAssigned ?? issue.isAssigned
  const openPrs = live?.linkedPrAttempts ?? issue.linkedPrAttempts
  const claims = live?.claimComments ?? issue.claimComments
  const closed = live?.state === 'closed'
  const taken = closed || isAssigned || openPrs > 0
  const checkedAt = live?.lastCheckedAt ?? issue.lastCheckedAt
  const stale = !checkedAt || Date.now() - new Date(checkedAt).getTime() > STALE_AFTER_HOURS * 3_600_000
  const r = issue.repo

  const formula = issue.belowLevel
    ? `${issue.basePoints} × ${issue.multiplier} × ½ = ${issue.effectivePoints} XP`
    : issue.multiplier === 1
      ? `${issue.effectivePoints} XP`
      : `${issue.basePoints} × ${issue.multiplier} = ${issue.effectivePoints} XP`

  return (
    <li
      className={`rounded-xl border bg-white p-4 dark:bg-slate-900 ${issue.locked ? 'border-dashed border-slate-300 opacity-60 dark:border-slate-700' : 'border-slate-200 dark:border-slate-800'}`}
      title={issue.locked && issue.unlocksAt ? `Unlocks at ${issue.unlocksAt} XP` : undefined}
      data-testid="issue-card"
    >
      {/* Repo line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {r.url ? (
            <a href={r.url} target="_blank" rel="noreferrer" className="font-medium text-slate-700 hover:underline dark:text-slate-200">
              {r.fullName}
            </a>
          ) : (
            <span className="font-medium">{r.fullName}</span>
          )}
          <span>⭐ {r.stars.toLocaleString()}</span>
          <span>🍴 {r.forks.toLocaleString()}</span>
          {r.license && <span>{r.license}</span>}
          {r.isPractice && <span className="text-indigo-600">practice repo</span>}
        </span>
        {r.contributingUrl && (
          <a href={r.contributingUrl} target="_blank" rel="noreferrer" className="hover:underline">
            📚 Contributing guide
          </a>
        )}
      </div>
      {(r.topLanguages.length > 0 || r.detectedTech.length > 0) && (
        <div className="mt-1 flex flex-wrap gap-1">
          {r.topLanguages.map((l) => (
            <span key={`l-${l}`} className={chip}>
              {l}
            </span>
          ))}
          {r.detectedTech.map((t) => (
            <span key={`t-${t}`} className={`${chip} border-dashed`}>
              {t}
            </span>
          ))}
        </div>
      )}

      {/* Title */}
      <a
        href={issue.url}
        target="_blank"
        rel="noreferrer"
        onClick={() => recheck.mutate()}
        className="mt-2 block font-semibold hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
      >
        #{issue.number} {issue.title}
      </a>

      {/* Level, difficulty, points */}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-indigo-600 px-2 py-0.5 font-semibold text-white">L{issue.level}</span>
        <TierBadge tier={issue.tier} />
        <span className="font-semibold text-indigo-700 dark:text-indigo-300" data-testid="points">
          {formula}
        </span>
        <span className="text-slate-500">{issue.difficultySource === 'MAINTAINER' ? 'difficulty set by maintainers' : 'auto-rated'}</span>
        {issue.locked && <span className="font-semibold text-slate-600 dark:text-slate-300">🔒 Unlocks at {issue.unlocksAt} XP</span>}
      </div>

      {/* Labels and activity */}
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        {issue.labels.map((l) => (
          <span key={l} className={chip}>
            {l}
          </span>
        ))}
        <span>opened {ago(issue.createdAtGh)}</span>
        <span>· {plural(issue.commentsCount, 'comment')}</span>
        {issue.reactionsCount > 0 && <span>· 👍 {issue.reactionsCount}</span>}
      </div>

      {/* Repo health */}
      <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
        <p>
          <strong>Health {r.health ?? 'checking…'}</strong>
          {r.pushedAt && <> · last commit {ago(r.pushedAt)}</>}
          {r.medianReplyHours != null && <> · first reply {duration(r.medianReplyHours)}</>}
          {r.mergeRate != null && <> · {Math.round(r.mergeRate * 100)}% of PRs merged</>}
        </p>
        <p className="flex flex-wrap gap-x-3">
          {yesNo(r.hasContributing, 'CONTRIBUTING')}
          {yesNo(r.hasCoc, 'CoC')}
          {yesNo(r.hasCi, 'CI')}
          <span>
            AI policy:{' '}
            {r.aiPolicy === 'MENTIONED' ? <span className="text-amber-700 dark:text-amber-400">⚠ read it</span> : r.aiPolicy === 'NONE' ? 'none' : 'unknown'}
          </span>
        </p>
      </div>

      {/* Competition */}
      <p className="mt-2 text-xs">
        <span className="text-slate-500">Competition: </span>
        {isAssigned ? <span className="text-rose-600">assigned</span> : <span>unassigned</span>}
        {' · '}
        <span className={openPrs > 0 ? 'text-rose-600' : ''}>{plural(openPrs, 'open PR')}</span>
        {' · '}
        <span className={claims > 0 ? 'text-amber-700 dark:text-amber-400' : ''}>{claims > 0 ? `${claims} asked to work on it` : 'nobody asked yet'}</span>
      </p>

      {issue.whyChips.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-1 text-xs">
          <span className="text-slate-500">Why this:</span>
          {issue.whyChips.map((w) => (
            <span key={w} className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
              {w}
            </span>
          ))}
        </p>
      )}

      {taken && (
        <p role="alert" className="mt-2 rounded-md bg-rose-50 p-2 text-xs text-rose-800 dark:bg-rose-900/30 dark:text-rose-200">
          {closed ? 'This issue was closed.' : isAssigned ? 'Someone was just assigned to this issue.' : 'Someone opened a PR for this issue.'} Pick another one.
        </p>
      )}

      {/* Actions */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="flex gap-2">
          <a
            href={issue.url}
            target="_blank"
            rel="noreferrer"
            onClick={() => recheck.mutate()}
            className="rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900"
          >
            Open issue
          </a>
          <button
            type="button"
            onClick={() => recheck.mutate()}
            disabled={recheck.isPending}
            className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {recheck.isPending ? 'Checking…' : 'Check now'}
          </button>
        </span>
        <span className={stale ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500'}>
          {stale ? 'may be outdated · ' : ''}checked {ago(checkedAt)}
        </span>
      </div>
    </li>
  )
}
