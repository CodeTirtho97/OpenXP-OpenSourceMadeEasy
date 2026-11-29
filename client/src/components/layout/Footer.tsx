import { Link, useLocation } from 'react-router'
import Logo from '../ui/Logo'
import { scrollToTop } from '../../utils/scroll'

// A strip of "contribution" squares that light up in a slow wave across the top of the footer
const CELLS = 48
const YEAR = new Date().getFullYear()

/**
 * One slim row: the brand on the left, the legal links on the right (the navbar already covers the pages).
 * `bare` (error and 404 screens) drops the links too.
 */
export default function Footer({ signedIn, bare = false }: { signedIn: boolean; bare?: boolean }) {
  const { pathname } = useLocation()
  // A link to the page you're already on glides back to its top
  const glideIfHere = (to: string) => () => {
    if (to === pathname) scrollToTop(true)
  }
  const home = signedIn ? '/dashboard' : '/'

  return (
    <footer className="relative mt-16 border-t border-line bg-surface/60">
      <div aria-hidden className="absolute inset-x-0 -top-0.5 flex gap-[3px] overflow-hidden">
        {Array.from({ length: CELLS }, (_, i) => (
          <span key={i} className="footer-cell h-1 flex-1" style={{ animationDelay: `${i * 90}ms` }} />
        ))}
      </div>

      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-muted">
        <p className="flex items-center gap-2">
          {bare ? (
            <Logo className="h-5 w-5" />
          ) : (
            <Link to={home} onClick={glideIfHere(home)} aria-label="OpenXP home" className="group">
              <Logo className="h-5 w-5" />
            </Link>
          )}
          <span className="font-semibold text-fg">© {YEAR} OpenXP</span>
        </p>
        {!bare && (
          <nav aria-label="Legal" className="flex items-center gap-2">
            <Link to="/privacy" onClick={glideIfHere('/privacy')} className="transition-colors hover:text-accent">
              Privacy
            </Link>
            <span aria-hidden className="text-line-strong">
              |
            </span>
            <Link to="/terms" onClick={glideIfHere('/terms')} className="transition-colors hover:text-accent">
              Terms
            </Link>
          </nav>
        )}
      </div>
    </footer>
  )
}
