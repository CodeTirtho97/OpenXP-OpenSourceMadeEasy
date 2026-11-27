import type { FeedIssue } from '../types/feed'
import TierBadge from './TierBadge'

/** A compact issue suggestion for the dashboard (the full card lives on Explore). */
export default function SuggestionCard({ issue }: { issue: FeedIssue }) {
  return (
    <li className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900" data-testid="suggestion">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {issue.repo.fullName} · ⭐ {issue.repo.stars.toLocaleString()}
      </p>
      <a href={issue.url} target="_blank" rel="noreferrer" className="mt-1 font-semibold hover:text-indigo-600 hover:underline dark:hover:text-indigo-400">
        {issue.title}
      </a>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-indigo-600 px-2 py-0.5 font-semibold text-white">L{issue.level}</span>
        <TierBadge tier={issue.tier} />
        <span className="font-semibold text-indigo-700 dark:text-indigo-300">{issue.effectivePoints} XP</span>
      </div>
      {issue.whyChips.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-1 text-xs">
          {issue.whyChips.map((w) => (
            <span key={w} className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
              {w}
            </span>
          ))}
        </p>
      )}
    </li>
  )
}
