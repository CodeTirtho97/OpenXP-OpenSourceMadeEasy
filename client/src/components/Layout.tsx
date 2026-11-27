import { useQueryClient } from '@tanstack/react-query'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { logout } from '../api/account'
import { useMe } from '../hooks/useMe'
import PlanBadge from './PlanBadge'
import UsageMeter from './UsageMeter'
import ErrorBoundary from './ErrorBoundary'

const link = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
    isActive ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
  }`

export default function Layout() {
  const { me } = useMe()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  async function signOut() {
    await logout().catch(() => undefined)
    queryClient.clear()
    navigate('/')
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <NavLink to={me ? '/dashboard' : '/'} className="flex items-baseline gap-2">
            <span className="text-xl font-extrabold tracking-tight text-indigo-600 dark:text-indigo-400">OpenXP</span>
            <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">Open Source. Made Fun.</span>
          </NavLink>

          <nav className="flex flex-wrap gap-1" aria-label="Main">
            {me ? (
              <NavLink to="/dashboard" className={link}>
                Dashboard
              </NavLink>
            ) : (
              <NavLink to="/" end className={link}>
                Home
              </NavLink>
            )}
            {me && (
              <NavLink to="/explore" className={link}>
                Explore
              </NavLink>
            )}
            {me && (
              <NavLink to="/tracker" className={link}>
                Tracker
              </NavLink>
            )}
            <NavLink to="/how-it-works" className={link}>
              How points work
            </NavLink>
            <NavLink to="/learn" className={link}>
              Learn
            </NavLink>
            {me && (
              <NavLink to="/settings" className={link}>
                Settings
              </NavLink>
            )}
            {me?.isAdmin && (
              <NavLink to="/admin" className={link}>
                Admin
              </NavLink>
            )}
          </nav>

          {me ? (
            <div className="flex items-center gap-3">
              <div className="hidden md:block">
                <UsageMeter />
              </div>
              <PlanBadge plan={me.plan} />
              <img src={me.avatarUrl} alt="" className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-700" />
              <span className="hidden text-sm font-medium sm:inline">{me.login}</span>
              <button type="button" onClick={signOut} className="rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800">
                Sign out
              </button>
            </div>
          ) : (
            <NavLink to="/login" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900">
              Sign in
            </NavLink>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>
      <footer className="mx-auto flex max-w-5xl flex-wrap gap-4 border-t border-slate-200 px-4 py-6 text-xs text-slate-500 dark:border-slate-800">
        <span>OpenXP · Open Source. Made Fun.</span>
        <NavLink to="/privacy" className="hover:underline">
          Privacy
        </NavLink>
        <NavLink to="/terms" className="hover:underline">
          Terms
        </NavLink>
        <span>Read-only: OpenXP never posts to GitHub for you.</span>
      </footer>
    </div>
  )
}
