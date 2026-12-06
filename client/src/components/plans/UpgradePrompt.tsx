import { Link } from 'react-router'
import { Crown } from 'lucide-react'
import { ApiError } from '../../api/client'

const FEATURE_TEXT: Record<string, string> = {
  freshFetches: 'fresh GitHub searches',
  prSyncs: 'PR syncs',
  gsocRefreshes: 'GSoC meter refreshes',
  maxLanguagesPerSearch: 'languages per search',
  maxActiveClaims: 'issues to work on at once (finish or remove one in your Tracker)',
  maxSavedPresets: 'saved presets',
  maxWatchedPrs: 'watched pull requests',
  resumeFormats: 'this export format',
}

/** Shown when the server says a plan limit was hit (QUOTA_EXCEEDED / PLAN_LIMIT). Renders nothing otherwise. */
export default function UpgradePrompt({ error }: { error: unknown }) {
  if (!(error instanceof ApiError) || (error.code !== 'QUOTA_EXCEEDED' && error.code !== 'PLAN_LIMIT')) return null
  const feature = FEATURE_TEXT[String(error.body.feature)] ?? 'this feature'
  const resetsAt = typeof error.body.resetsAt === 'string' ? new Date(error.body.resetsAt) : null

  return (
    <div role="status" className="flex gap-3 rounded-xl border border-xp/40 bg-xp-soft p-4 text-sm">
      <Crown aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-xp" />
      <div>
        {error.code === 'QUOTA_EXCEEDED' ? (
          <p>
            You've used all of today's {feature}
            {resetsAt && <> (resets at {resetsAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</>}. You can keep browsing the results that
            are already here.
          </p>
        ) : (
          <p>The Free plan doesn't include more {feature}.</p>
        )}
        <p className="mt-1 text-muted">
          <strong className="text-fg">Pro</strong> raises these limits. It’s in early access while in beta, and opens to everyone later.{' '}
          <Link to="/plans" className="font-semibold text-xp underline underline-offset-2">
            Compare plans
          </Link>
        </p>
      </div>
    </div>
  )
}
