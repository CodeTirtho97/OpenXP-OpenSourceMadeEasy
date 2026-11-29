import { Navigate } from 'react-router'
import { useMe } from '../../hooks/useMe'
import Home from '../../pages/Home'
import ErrorScreen from '../errors/ErrorScreen'

/** The "/" route: signed-in players always land on their Dashboard, everyone else sees the landing page. */
export default function HomeGate() {
  const { me, isPending, error, failureCount, failureReason, isFetching, refetch } = useMe()
  // Can't tell who's here because the server, database or network is down: say so (and reconnect on its own)
  // instead of leaving a blank page while the session check retries
  const problem = error ?? (isPending && failureCount >= 2 ? failureReason : null)
  if (problem) return <ErrorScreen error={problem} onRetry={() => void refetch()} retrying={isFetching && Boolean(error)} />
  // Wait for the session check so a signed-in player never sees the landing page flash first
  if (isPending) return null
  if (me) return <Navigate to="/dashboard" replace />
  return <Home />
}
