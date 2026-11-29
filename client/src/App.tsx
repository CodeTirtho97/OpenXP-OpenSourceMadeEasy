import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { useEffect } from 'react'
import { MutationCache, QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import Layout from './components/layout/Layout'
import RequireAuth from './components/auth/RequireAuth'
import HomeGate from './components/auth/HomeGate'
import { announceChange, listenForChanges, refreshOverview } from './utils/liveSync'
import { lazyPage, preloadPages } from './utils/lazyPage'

// The landing page (via HomeGate) ships in the main bundle; every other page downloads when first opened
const Admin = lazyPage(() => import('./pages/Admin'), { preload: false })
const Dashboard = lazyPage(() => import('./pages/Dashboard'))
const Explore = lazyPage(() => import('./pages/Explore'))
const HowItWorks = lazyPage(() => import('./pages/HowItWorks'))
const Wiki = lazyPage(() => import('./pages/Wiki'))
const Login = lazyPage(() => import('./pages/Login'))
const Settings = lazyPage(() => import('./pages/Settings'))
const Tracker = lazyPage(() => import('./pages/Tracker'))
const Privacy = lazyPage(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })))
const Terms = lazyPage(() => import('./pages/Legal').then((m) => ({ default: m.Terms })))
const Plans = lazyPage(() => import('./pages/Plans'))
const NotFound = lazyPage(() => import('./pages/NotFound'))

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

/** The app shell: data cache, cross-tab sync, page preloading and every route. */
export default function App() {
  useEffect(preloadPages, [])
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
