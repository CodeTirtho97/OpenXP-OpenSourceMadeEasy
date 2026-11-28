import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { useEffect } from 'react'
import { MutationCache, QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import Admin from './pages/Admin'
import Dashboard from './pages/Dashboard'
import Explore from './pages/Explore'
import HomeGate from './components/HomeGate'
import HowItWorks from './pages/HowItWorks'
import Wiki from './pages/Wiki'
import Login from './pages/Login'
import Settings from './pages/Settings'
import Tracker from './pages/Tracker'
import { Privacy, Terms } from './pages/Legal'
import Plans from './pages/Plans'
import NotFound from './pages/NotFound'
import { announceChange, listenForChanges, refreshOverview } from './utils/liveSync'

// Any change the user makes (claim, sync, settings, search…) refreshes the overview data, here and in other open tabs
const queryClient: QueryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSuccess: () => {
      refreshOverview(queryClient)
      announceChange()
    },
  }),
})

/** Refreshes this tab when another tab changes the user's data. */
function LiveSync() {
  const client = useQueryClient()
  useEffect(() => listenForChanges(client), [client])
  return null
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LiveSync />
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomeGate />} />
            <Route path="how-it-works" element={<HowItWorks />} />
            <Route path="wiki" element={<Wiki />} />
            <Route path="learn" element={<Navigate to="/wiki" replace />} />
            <Route path="plans" element={<Plans />} />
            <Route path="privacy" element={<Privacy />} />
            <Route path="terms" element={<Terms />} />
            <Route path="login" element={<Login />} />
            <Route element={<RequireAuth />}>
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="explore" element={<Explore />} />
              <Route path="tracker" element={<Tracker />} />
              <Route path="settings" element={<Settings />} />
            </Route>
            <Route element={<RequireAuth adminOnly />}>
              <Route path="admin" element={<Admin />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
