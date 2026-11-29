import { Link } from 'react-router'
import { buttonClass } from '../ui/buttonClass'
import GitHubMark from '../ui/GitHubMark'
import Reveal from '../ui/Reveal'

// Floating hexagons behind the band: [left %, top %, size px, delay s, colour]
const HEXES: [number, number, number, number, string][] = [
  [6, 20, 46, 0, 'text-accent'],
  [16, 68, 26, 1.4, 'text-level'],
  [84, 18, 34, 0.6, 'text-xp'],
  [92, 62, 52, 2, 'text-accent'],
  [74, 78, 22, 1, 'text-level'],
  [28, 12, 18, 2.4, 'text-xp'],
]

/** The landing page's closing call to sign in. */
export default function FinalCta() {
  return (
    <Reveal as="section" className="relative overflow-hidden rounded-3xl border border-line bg-surface px-6 py-16 text-center">
      <div aria-hidden className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(ellipse 50% 60% at 50% 100%, var(--glow), transparent 70%)' }} />
      {HEXES.map(([l, t, s, d, c], i) => (
        <svg key={i} viewBox="0 0 40 44" aria-hidden className={`absolute animate-float ${c}`} style={{ left: `${l}%`, top: `${t}%`, width: s, height: s, animationDelay: `${d}s` }}>
          <path d="M20 2 37.3 12v20L20 42 2.7 32V12z" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="2" />
        </svg>
      ))}
      <div className="relative">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">Player 1, ready?</p>
        <h2 className="mx-auto mt-3 max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">Your first merged PR starts here.</h2>
        <p className="mx-auto mt-4 max-w-lg text-muted">Free to start. Sign in with GitHub, pick your languages and get your Top 3 matches.</p>
        <Link to="/login" className={buttonClass('primary', 'lg', 'mt-8')}>
          <GitHubMark className="h-4 w-4" />
          Start with GitHub
        </Link>
      </div>
    </Reveal>
  )
}
