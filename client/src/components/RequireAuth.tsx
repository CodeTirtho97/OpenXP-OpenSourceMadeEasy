import { Navigate, Outlet } from 'react-router'
import { useMe } from '../hooks/useMe'

/** Route guard: signed-out users go to /login (with a reason if their GitHub access was revoked). */
export default function RequireAuth({ adminOnly = false }: { adminOnly?: boolean }) {
  const { me, reason, isPending, error } = useMe()
  if (isPending) return <p className="text-slate-500">Loading…</p>
  if (error) return <p role="alert" className="text-rose-600">Couldn't reach the server. Please try again.</p>
  if (!me) return <Navigate to={reason === 'TOKEN_REVOKED' ? '/login?error=token_revoked' : '/login'} replace />
  if (adminOnly && !me.isAdmin)
    return (
      <p role="alert" className="text-slate-600 dark:text-slate-300">
        This page is for admins only.
      </p>
    )
  return <Outlet />
}
