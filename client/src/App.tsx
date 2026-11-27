import { BrowserRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import Admin from './pages/Admin'
import Dashboard from './pages/Dashboard'
import Explore from './pages/Explore'
import Home from './pages/Home'
import HowItWorks from './pages/HowItWorks'
import Learn from './pages/Learn'
import Login from './pages/Login'
import Settings from './pages/Settings'
import Tracker from './pages/Tracker'

const queryClient = new QueryClient()

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="how-it-works" element={<HowItWorks />} />
            <Route path="learn" element={<Learn />} />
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
            <Route path="*" element={<p>Page not found.</p>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
