import { Navigate, Outlet } from 'react-router'
import { useMe } from '../../hooks/useMe'
import ErrorScreen from '../errors/ErrorScreen'

/**
 * Route guard: signed-out users go to /login (with a reason if their GitHub access was revoked).
 * If the session check can't get through (offline, server or database down), shows the outage screen, already after
 * the second failed attempt rather than waiting out every retry.
 */
export default function RequireAuth({ adminOnly = false }: { adminOnly?: boolean }) {
  const { me, reason, isPending, error, failureCount, failureReason, isFetching, refetch } = useMe()
  const problem = error ?? (isPending && failureCount >= 2 ? failureReason : null)
  if (problem) return <ErrorScreen error={problem} onRetry={() => void refetch()} retrying={isFetching && Boolean(error)} />
  if (isPending) return <p className="text-muted">Loading…</p>
  if (!me) return <Navigate to={reason === 'TOKEN_REVOKED' ? '/login?error=token_revoked' : '/login'} replace />
  if (adminOnly && !me.isAdmin)
    return (
      <p role="alert" className="text-muted">
        This page is for admins only.
      </p>
    )
  return <Outlet />
}
