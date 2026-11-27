import TierBadge from './TierBadge'
import type { IssueSummary } from '../types/search'

function ago(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (days <= 0) return 'today'
  if (days === 1) return '1 day ago'
  if (days < 30) return `${days} days ago`
  const months = Math.floor(days / 30)
  return months === 1 ? '1 month ago' : `${months} months ago`
}

/** One fetched issue (v1). Slice 7 replaces this with the full IssueCard. */
export default function IssueRow({ issue }: { issue: IssueSummary }) {
  const contested = issue.claimComments + issue.linkedPrAttempts > 0
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-medium text-slate-700 dark:text-slate-200">{issue.repo.fullName}</span>
        <span>⭐ {issue.repo.stars.toLocaleString()}</span>
        {issue.repo.primaryLanguage && <span>{issue.repo.primaryLanguage}</span>}
        <span title="Repo health (activity, reply speed, merge rate, community files)">Health {issue.repo.health ?? 'checking…'}</span>
      </div>
      <a href={issue.url} target="_blank" rel="noreferrer" className="mt-1 block font-semibold hover:text-indigo-600 hover:underline dark:hover:text-indigo-400">
        #{issue.number} {issue.title}
      </a>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-indigo-600 px-2 py-0.5 font-semibold text-white">L{issue.level}</span>
        <TierBadge tier={issue.tier} />
        <span className="font-semibold text-indigo-700 dark:text-indigo-300">{issue.basePoints} XP base</span>
        {issue.difficultySource === 'MAINTAINER' && <span className="text-slate-500">difficulty set by maintainers</span>}
        {issue.labels.map((l) => (
          <span key={l} className="rounded-full border border-slate-300 px-2 py-0.5 text-slate-600 dark:border-slate-700 dark:text-slate-300">
            {l}
          </span>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-slate-500 dark:text-slate-400">
        <span>opened {ago(issue.createdAtGh)}</span>
        <span>
          {issue.commentsCount} comment{issue.commentsCount === 1 ? '' : 's'}
        </span>
        {contested ? (
          <span className="text-amber-700 dark:text-amber-400">
            {issue.claimComments > 0 && `${issue.claimComments} asked to work on it`}
            {issue.claimComments > 0 && issue.linkedPrAttempts > 0 && ' · '}
            {issue.linkedPrAttempts > 0 && `${issue.linkedPrAttempts} open PR${issue.linkedPrAttempts > 1 ? 's' : ''}`}
          </span>
        ) : (
          <span className="text-emerald-700 dark:text-emerald-400">no competition yet</span>
        )}
      </div>
    </li>
  )
}
