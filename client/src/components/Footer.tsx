import { Link, useLocation } from 'react-router'
import { ShieldCheck } from 'lucide-react'
import CommitLine from './CommitLine'
import Logo from './ui/Logo'
import { scrollToTop } from '../utils/scroll'

type Col = { title: string; links: { label: string; to: string; external?: boolean }[] }

// A strip of "contribution" squares that light up in a slow wave across the top of the footer
const CELLS = 48
const YEAR = new Date().getFullYear()

export default function Footer({ signedIn }: { signedIn: boolean }) {
  const { pathname } = useLocation()
  // A link to the page you're already on glides back to its top (the hero, or the dashboard header)
  const glideIfHere = (to: string) => () => {
    if (to === pathname) scrollToTop(true)
  }
  const cols: Col[] = [
    {
      title: 'Play',
      links: signedIn
        ? [
            { label: 'Your dashboard', to: '/dashboard' },
            { label: 'Explore issues', to: '/explore' },
            { label: 'Your tracker', to: '/tracker' },
          ]
        : [
            { label: 'Overview', to: '/' },
            { label: 'Sign in with GitHub', to: '/login' },
          ],
    },
    {
      title: 'Learn',
      links: [
        { label: 'Scoring and levels', to: '/how-it-works' },
        { label: 'Free and Pro plans', to: '/plans' },
        { label: 'Wiki', to: '/wiki' },
        { label: 'opensource.guide', to: 'https://opensource.guide/', external: true },
      ],
    },
    {
      title: 'Legal',
      links: [
        { label: 'Privacy', to: '/privacy' },
        { label: 'Terms', to: '/terms' },
      ],
    },
  ]

  return (
    <footer className="relative mt-16 border-t border-line bg-surface/60">
      <div aria-hidden className="absolute inset-x-0 -top-0.5 flex gap-[3px] overflow-hidden">
        {Array.from({ length: CELLS }, (_, i) => (
          <span key={i} className="footer-cell h-1 flex-1" style={{ animationDelay: `${i * 90}ms` }} />
        ))}
      </div>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Link to={signedIn ? '/dashboard' : '/'} onClick={glideIfHere(signedIn ? '/dashboard' : '/')} className="group inline-flex items-center gap-2.5">
            <Logo className="h-9 w-9" />
            <span className="text-lg font-bold tracking-tight">OpenXP</span>
          </Link>
          <p className="mt-3 max-w-xs text-sm text-muted">A contribution finder and XP tracker for developers getting started in open source.</p>
          <p className="mt-4 flex items-center gap-2 text-xs text-muted">
            <ShieldCheck aria-hidden className="h-4 w-4 shrink-0 text-success" />
            <span>
              <span className="font-semibold text-success">Read-only.</span> Never posts for you.
            </span>
          </p>
        </div>
        {cols.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">{c.title}</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map((l) => (
                <li key={l.label}>
                  {l.external ? (
                    <a href={l.to} target="_blank" rel="noreferrer" className="transition-colors hover:text-accent">
                      {l.label} ↗
                    </a>
                  ) : (
                    <Link to={l.to} onClick={glideIfHere(l.to)} className="transition-colors hover:text-accent">
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-muted">
          <p>
            <span className="font-semibold text-fg">© {YEAR} OpenXP</span>
            <span aria-hidden className="mx-2 text-line-strong">|</span>
            Built for first-time contributors.
          </p>
          <CommitLine />
        </div>
      </div>
    </footer>
  )
}
