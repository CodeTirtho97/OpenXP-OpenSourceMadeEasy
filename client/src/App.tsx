import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import Admin from './pages/Admin'
import Dashboard from './pages/Dashboard'
import Explore from './pages/Explore'
import Home from './pages/Home'
import HowItWorks from './pages/HowItWorks'
import Wiki from './pages/Wiki'
import Login from './pages/Login'
import Settings from './pages/Settings'
import Tracker from './pages/Tracker'
import { Privacy, Terms } from './pages/Legal'
import Plans from './pages/Plans'

const queryClient = new QueryClient()

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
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
            <Route
              path="*"
              element={
                <div className="py-16 text-center">
                  <p className="font-mono text-6xl font-bold text-accent">404</p>
                  <p className="mt-2 font-mono text-xs uppercase tracking-[0.14em] text-muted">level not found</p>
                  <h1 className="mt-4 text-2xl font-bold">Page not found</h1>
                  <p className="mt-2 text-muted">That page doesn't exist. Try the menu above.</p>
                </div>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
