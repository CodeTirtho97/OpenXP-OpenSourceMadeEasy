import { Navigate, useSearchParams } from 'react-router'
import { useMe } from '../hooks/useMe'

const ERRORS: Record<string, string> = {
  access_denied: 'You cancelled the GitHub sign-in. No problem. Try again whenever you like.',
  state_mismatch: 'That sign-in attempt expired. Please try again.',
  oauth_failed: "GitHub didn't accept the sign-in. Please try again.",
  github_unreachable: "Couldn't reach GitHub. Check your connection and try again.",
  db_unavailable: "OpenXP's database is unavailable right now. Please try again in a minute.",
  token_revoked: 'Your GitHub access was revoked or expired. Please sign in again.',
}

export default function Login() {
  const [params] = useSearchParams()
  const { me } = useMe()
  if (me) return <Navigate to="/dashboard" replace />

  const errorCode = params.get('error')
  const error = errorCode ? (ERRORS[errorCode] ?? 'Sign-in failed. Please try again.') : null

  return (
    <div className="mx-auto max-w-md space-y-6 py-8 text-center">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Sign in to OpenXP</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">Open Source. Made Fun.</p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-900/30 dark:text-rose-200">
          {error}
        </p>
      )}

      <a
        href="/api/auth/login"
        className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
      >
        <svg aria-hidden viewBox="0 0 16 16" className="h-5 w-5 fill-current">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
        </svg>
        Sign in with GitHub
      </a>

      <div className="rounded-lg border border-slate-200 bg-white p-4 text-left text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <p className="font-semibold text-slate-800 dark:text-slate-100">What OpenXP can access</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Your public GitHub profile (name and avatar) and public repositories.</li>
          <li>
            It's <strong>read-only</strong>: OpenXP never posts comments, stars repos, opens PRs or assigns issues.
          </li>
          <li>You can delete your account and all its data at any time in Settings.</li>
        </ul>
      </div>
    </div>
  )
}
