import { Suspense, useEffect, useRef, useState, type ComponentType } from 'react'
import { scrollToTop } from '../../utils/scroll'
import { useQueryClient } from '@tanstack/react-query'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { BookOpen, Compass, Crown, Gauge, House, LayoutDashboard, Menu, SquareKanban, X, type LucideProps } from 'lucide-react'
import { logout } from '../../api/account'
import { useMe } from '../../hooks/useMe'
import { cx } from '../../utils/cx'
import { announceChange } from '../../utils/liveSync'
import AccountMenu from './AccountMenu'
import ErrorBoundary from '../errors/ErrorBoundary'
import Footer from './Footer'
import { BareLayoutContext } from './bareLayout'
import Logo from '../ui/Logo'
import ThemeToggle from '../ui/ThemeToggle'
import Tooltip from '../ui/Tooltip'
import GitHubMark from '../ui/GitHubMark'
import { buttonClass } from '../ui/buttonClass'

/** `tip`: the few words its tooltip says about the page */
type Item = { to: string; label: string; tip: string; icon: ComponentType<LucideProps>; end?: boolean }

// The page you're on: accent border, tint and text, with a glowing bar underneath. Others light up softly on hover.
const navLink = ({ isActive }: { isActive: boolean }) =>
  cx(
    'group relative flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-all duration-200',
    isActive
      ? 'border-accent/60 bg-accent-soft font-semibold text-accent shadow-[0_0_18px_-8px_var(--accent)] after:absolute after:-bottom-[7px] after:left-1/2 after:h-0.5 after:w-6 after:-translate-x-1/2 after:rounded-full after:bg-accent after:shadow-[0_0_8px_var(--accent)] max-md:after:hidden'
      : 'border-transparent text-muted hover:border-line hover:bg-surface-2/60 hover:text-fg',
  )

/** A nav tooltip: the page's name (shown here because tablets only show the icon) and what it's for. */
function NavTip({ label, tip }: { label: string; tip: string }) {
  return (
    <>
      <span className="block font-semibold">{label}</span>
      <span className="block text-muted">{tip}</span>
    </>
  )
}

/** The page frame: header navigation, account menu, the current page and the footer. */
export default function Layout() {
  const { me } = useMe()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const header = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  // Any page change closes the phone menu, including the browser's Back and Forward buttons
  const [menuPath, setMenuPath] = useState(pathname)
  if (menuPath !== pathname) {
    setMenuPath(pathname)
    setMenuOpen(false)
  }
  // The phone menu also closes on a tap outside the header, or on Escape (focus goes back to its button)
  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: PointerEvent) => !header.current?.contains(e.target as Node) && setMenuOpen(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMenuOpen(false)
      menuButton.current?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])
  // The error and 404 screens hide the navigation (see bareLayout.ts)
  const [bare, setBare] = useState(false)

  async function signOut() {
    await logout().catch(() => undefined)
    queryClient.clear()
    announceChange() // other open tabs notice the sign-out too
    navigate('/')
  }

  const items: Item[] = me
    ? [
        { to: '/dashboard', label: 'Dashboard', tip: 'Your progress at a glance', icon: LayoutDashboard },
        { to: '/explore', label: 'Explore', tip: 'Find issues at your level', icon: Compass },
        { to: '/tracker', label: 'Tracker', tip: 'Your claims and pull requests', icon: SquareKanban },
        { to: '/how-it-works', label: 'Scoring', tip: 'How XP and levels work', icon: Gauge },
        { to: '/wiki', label: 'Wiki', tip: 'Guides from zero to merged', icon: BookOpen },
      ]
    : [
        { to: '/', label: 'Home', tip: 'What OpenXP is about', icon: House, end: true },
        { to: '/how-it-works', label: 'Scoring', tip: 'How XP and levels work', icon: Gauge },
        { to: '/wiki', label: 'Wiki', tip: 'Guides from zero to merged', icon: BookOpen },
        { to: '/plans', label: 'Plans', tip: 'Free and Pro compared', icon: Crown },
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
      <header ref={header} className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur-md">
        <div className="relative mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <NavLink to={me ? '/dashboard' : '/'} className="group flex shrink-0 items-center gap-2.5" onClick={() => close(me ? '/dashboard' : '/')}>
            <Logo />
            <span className="flex flex-col leading-none">
              <span className="text-lg font-bold tracking-tight">OpenXP</span>
              <span className="mt-0.5 hidden font-mono text-[10px] text-muted sm:inline">Open Source. Made Fun.</span>
            </span>
          </NavLink>

          {/* One pill of links: centred on desktop, a dropdown on phones */}
          {!bare && (
            <nav
              aria-label="Main"
              className={cx(
                'md:static md:mx-auto md:flex md:flex-row md:items-center md:gap-0.5 md:rounded-xl md:border md:border-line md:bg-surface/70 md:p-1 md:shadow-none',
                menuOpen ? 'absolute inset-x-0 top-full flex flex-col gap-1 border-b border-line bg-surface p-3 shadow-xl' : 'hidden',
              )}
            >
              {items.map((item) => (
                <Tooltip key={item.to} className="max-md:flex" content={<NavTip label={item.label} tip={item.tip} />}>
                  <NavLink to={item.to} end={item.end} className={(s) => cx(navLink(s), 'max-md:w-full')} onClick={() => close(item.to)}>
                    <item.icon aria-hidden className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                    {/* Icon-only on tablets, labelled on phones (menu) and desktops */}
                    <span className="md:sr-only lg:not-sr-only">{item.label}</span>
                  </NavLink>
                </Tooltip>
              ))}
            </nav>
          )}

          <div className={cx('ml-auto flex items-center gap-2', !bare && 'md:ml-0')}>
            <ThemeToggle />
            {bare ? null : me ? (
              <AccountMenu me={me} onSignOut={signOut} />
            ) : (
              <NavLink to="/login" className={buttonClass('primary', 'sm', 'py-1.5')}>
                <GitHubMark className="h-3.5 w-3.5" />
                Sign in
              </NavLink>
            )}
            {!bare && (
              <button
                ref={menuButton}
                type="button"
                className="grid h-9 w-9 place-items-center rounded-lg border border-line text-muted md:hidden"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
              >
                {menuOpen ? <X aria-hidden className="h-4 w-4" /> : <Menu aria-hidden className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>
      </header>

      <main key={pathname} className="mx-auto w-full max-w-6xl flex-1 animate-fade-up px-4 py-10">
        <BareLayoutContext.Provider value={setBare}>
          <ErrorBoundary>
            {/* While a page's code downloads (first visit only), hold its space so the footer doesn't jump */}
            <Suspense fallback={<div aria-busy="true" className="min-h-[60vh]" />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </BareLayoutContext.Provider>
      </main>

      <Footer signedIn={Boolean(me)} bare={bare} />
    </div>
  )
}
