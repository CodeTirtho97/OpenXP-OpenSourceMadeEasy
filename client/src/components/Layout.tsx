import { useEffect, useRef, useState, type ComponentType } from 'react'
import { scrollToTop } from '../utils/scroll'
import { useQueryClient } from '@tanstack/react-query'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { BookOpen, Compass, Crown, Gauge, House, LayoutDashboard, Menu, SquareKanban, X, type LucideProps } from 'lucide-react'
import { logout } from '../api/account'
import { useMe } from '../hooks/useMe'
import { cx } from '../utils/cx'
import AccountMenu from './AccountMenu'
import ErrorBoundary from './ErrorBoundary'
import Footer from './Footer'
import Logo from './ui/Logo'
import ThemeToggle from './ui/ThemeToggle'
import GitHubMark from './ui/GitHubMark'
import { buttonClass } from './ui/buttonClass'

type Item = { to: string; label: string; icon: ComponentType<LucideProps>; end?: boolean }

const navLink = ({ isActive }: { isActive: boolean }) =>
  cx(
    'group flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-all',
    isActive ? 'bg-bg text-fg shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg',
  )

export default function Layout() {
  const { me } = useMe()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  async function signOut() {
    await logout().catch(() => undefined)
    queryClient.clear()
    navigate('/')
  }

  const items: Item[] = me
    ? [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/explore', label: 'Explore', icon: Compass },
        { to: '/tracker', label: 'Tracker', icon: SquareKanban },
        { to: '/how-it-works', label: 'Scoring', icon: Gauge },
        { to: '/wiki', label: 'Wiki', icon: BookOpen },
      ]
    : [
        { to: '/', label: 'Home', icon: House, end: true },
        { to: '/how-it-works', label: 'Scoring', icon: Gauge },
        { to: '/wiki', label: 'Wiki', icon: BookOpen },
        { to: '/plans', label: 'Plans', icon: Crown },
      ]
  // A new page opens at its top (the old scroll position would otherwise carry over)
  const lastPath = useRef(pathname)
  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    scrollToTop()
  }, [pathname])

  // Closes the phone menu; a link to the page you're on glides back to its top
  const close = (to?: string) => {
    setMenuOpen(false)
    if (to === pathname) scrollToTop(true)
  }

  return (
    <div className="app-backdrop flex min-h-screen flex-col bg-bg text-fg">
      <header className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur-md">
        <div className="relative mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <NavLink to={me ? '/dashboard' : '/'} className="group flex shrink-0 items-center gap-2.5" onClick={() => close(me ? '/dashboard' : '/')}>
            <Logo />
            <span className="flex flex-col leading-none">
              <span className="text-lg font-bold tracking-tight">OpenXP</span>
              <span className="mt-0.5 hidden font-mono text-[10px] text-muted sm:inline">Open Source. Made Fun.</span>
            </span>
          </NavLink>

          {/* One pill of links: centred on desktop, a dropdown on phones */}
          <nav
            aria-label="Main"
            className={cx(
              'md:static md:mx-auto md:flex md:flex-row md:items-center md:gap-0.5 md:rounded-xl md:border md:border-line md:bg-surface/70 md:p-1 md:shadow-none',
              menuOpen ? 'absolute inset-x-0 top-full flex flex-col gap-1 border-b border-line bg-surface p-3 shadow-xl' : 'hidden',
            )}
          >
            {items.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navLink} title={item.label} onClick={() => close(item.to)}>
                <item.icon aria-hidden className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                {/* Icon-only on tablets, labelled on phones (menu) and desktops */}
                <span className="md:sr-only lg:not-sr-only">{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <ThemeToggle />
            {me ? (
              <AccountMenu me={me} onSignOut={signOut} />
            ) : (
              <NavLink to="/login" className={buttonClass('primary', 'sm', 'py-1.5')}>
                <GitHubMark className="h-3.5 w-3.5" />
                Sign in
              </NavLink>
            )}
            <button
              type="button"
              className="grid h-9 w-9 place-items-center rounded-lg border border-line text-muted md:hidden"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X aria-hidden className="h-4 w-4" /> : <Menu aria-hidden className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main key={pathname} className="mx-auto w-full max-w-6xl flex-1 animate-fade-up px-4 py-10">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>

      <Footer signedIn={Boolean(me)} />
    </div>
  )
}
