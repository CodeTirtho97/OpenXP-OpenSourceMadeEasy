import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { ArrowRight, ChevronRight, Eye, GitPullRequest, KeyRound, Loader2, Lock, Search, Trash2, TriangleAlert, Zap, type LucideProps } from 'lucide-react'
import { useAutoCycle } from '../hooks/useAutoCycle'
import { useMe } from '../hooks/useMe'
import { buttonClass } from '../components/ui/buttonClass'
import GitHubMark from '../components/ui/GitHubMark'
import Logo from '../components/ui/Logo'
import { cx } from '../utils/cx'
import { prefersMotion } from '../utils/motion'
import { goTo } from '../utils/navigate'

const LOGIN_URL = '/api/auth/login'

const ERRORS: Record<string, string> = {
  access_denied: 'You cancelled the GitHub sign-in. No problem. Try again whenever you like.',
  state_mismatch: 'That sign-in attempt expired. Please try again.',
  oauth_failed: "GitHub didn't accept the sign-in. Please try again.",
  github_unreachable: "Couldn't reach GitHub. Check your connection and try again.",
  db_unavailable: "OpenXP's database is unavailable right now. Please try again in a minute.",
  token_revoked: 'Your GitHub access was revoked or expired. Please sign in again.',
}

// The loop every player runs, as on Home. The highlight moves along it.
const LOOP = [
  { icon: Search, title: 'Find an issue' },
  { icon: GitPullRequest, title: 'Ship a PR' },
  { icon: Zap, title: 'Earn XP' },
]
const LOOP_MS = 2000

// What to know before clicking. Each line matches the server (auth/oauth.ts, auth/session.ts, auth/tokenCrypto.ts, routes/me.ts).
// Each point has its own colour: a soft tile that fills in when the row is hovered (colour only, nothing moves)
const TRUST: { icon: ComponentType<LucideProps>; title: string; text: ReactNode; tile: string; row: string }[] = [
  {
    icon: KeyRound,
    title: 'Why GitHub?',
    text: 'Your contributions already live there. XP comes from your merged PRs, and there’s no new password to remember.',
    tile: 'bg-level-soft text-level ring-level/30 group-hover:bg-level group-hover:text-bg',
    row: 'hover:border-level/40',
  },
  {
    icon: Eye,
    title: 'Read-only, public data',
    text: 'Only your public profile, PRs and commits. No private repos. OpenXP never posts, stars or opens anything for you.',
    tile: 'bg-accent-soft text-accent ring-accent/30 group-hover:bg-accent group-hover:text-accent-fg',
    row: 'hover:border-accent/40',
  },
  {
    icon: Lock,
    title: 'Kept safe',
    text: (
      <>
        Your GitHub token is encrypted (<span className="whitespace-nowrap">AES-256-GCM</span>). Sessions use HTTPS-only cookies, and every sign-in is verified.
      </>
    ),
    tile: 'bg-success-soft text-success ring-success/30 group-hover:bg-success group-hover:text-bg',
    row: 'hover:border-success/40',
  },
  {
    icon: Trash2,
    title: 'Yours to delete',
    text: 'Delete your account in Settings any time. Your data goes, and OpenXP’s GitHub access is revoked.',
    tile: 'bg-xp-soft text-xp ring-xp/30 group-hover:bg-xp group-hover:text-bg',
    row: 'hover:border-xp/40',
  },
]

// After the click: connect to GitHub, then sign in. Neutral wording: GitHub may show its page, or skip it and return straight to the dashboard if already authorised
type Phase = 'idle' | 'linking' | 'opening'
const LINK_MS = 700
const OPEN_MS = 1200

/** OpenXP and GitHub, joined by a line. Clicking sign-in sends packets across and lights GitHub up. */
function Handshake({ phase }: { phase: Phase }) {
  const busy = phase !== 'idle'
  return (
    <div aria-hidden className="mx-auto flex w-full max-w-[16rem] items-center gap-3">
      <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-line bg-bg/60">
        <Logo className="h-10 w-10" />
      </span>
      <span className="relative h-4 flex-1">
        <span className={cx('absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2 border-dashed transition-colors duration-300', busy ? 'border-accent' : 'border-line-strong')} />
        {busy &&
          [0, 1, 2].map((i) => (
            <span
              key={i}
              className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 animate-travel rounded-full bg-accent shadow-[0_0_10px_var(--accent)]"
              style={{ animationDelay: `${i * 0.26}s` } as CSSProperties}
            />
          ))}
      </span>
      <span className={cx('relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl border bg-bg/60 transition-colors duration-300', phase === 'opening' ? 'border-accent text-accent' : 'border-line text-fg')}>
        <GitHubMark className="relative h-8 w-8" />
      </span>
    </div>
  )
}

/** Find an issue › Ship a PR › Earn XP, lighting up one step after another. Hover a step to hold it. */
function Loop() {
  const { index, select, bind } = useAutoCycle<HTMLOListElement>(LOOP.length, LOOP_MS)
  return (
    <ol {...bind} aria-label="How it works" className="mt-6 inline-flex self-center items-center gap-1 rounded-full border border-line bg-bg/40 p-1 text-xs font-semibold">
      {LOOP.map((x, i) => {
        const on = i === index
        return (
          <li key={x.title} className="flex items-center gap-1">
            {i > 0 && <ChevronRight aria-hidden className={cx('hidden h-3.5 w-3.5 transition-colors sm:block duration-500', on ? 'text-accent' : 'text-muted/50')} />}
            <span
              aria-current={on ? 'step' : undefined}
              onPointerEnter={() => select(i)}
              className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 whitespace-nowrap sm:px-3 transition-colors duration-500', on ? 'bg-accent-soft text-accent' : 'text-muted')}
            >
              <x.icon aria-hidden className="hidden h-3.5 w-3.5 sm:block" />
              {x.title}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Sign-in: the card on one side, what to know before clicking on the other. The same for new and returning players. */
export default function Login() {
  const [params] = useSearchParams()
  const { me } = useMe()
  const [phase, setPhase] = useState<Phase>('idle')
  const timers = useRef<number[]>([])

  useEffect(() => {
    // Coming back with the browser's Back button restores this page from cache: reset it
    const reset = (e: PageTransitionEvent) => e.persisted && setPhase('idle')
    window.addEventListener('pageshow', reset)
    const pending = timers.current
    return () => {
      window.removeEventListener('pageshow', reset)
      pending.forEach(clearTimeout)
    }
  }, [])

  if (me) return <Navigate to="/dashboard" replace />

  const errorCode = params.get('error')
  const error = errorCode ? (ERRORS[errorCode] ?? 'Sign-in failed. Please try again.') : null

  const signIn = (e: MouseEvent<HTMLAnchorElement>) => {
    if (phase !== 'idle') return e.preventDefault()
    if (!prefersMotion()) return // no animation: follow the link straight away
    e.preventDefault()
    setPhase('linking')
    timers.current.push(
      window.setTimeout(() => setPhase('opening'), LINK_MS),
      window.setTimeout(() => goTo(LOGIN_URL), OPEN_MS),
    )
  }

  const label = phase === 'linking' ? 'Connecting to GitHub…' : phase === 'opening' ? 'Signing you in…' : error ? 'Try again with GitHub' : 'Sign in with GitHub'

  return (
    <div className="relative mx-auto grid max-w-5xl items-stretch gap-10 py-8 sm:py-12 lg:grid-cols-2 lg:gap-14">
      {/* Soft glow behind the card; brighter while signing in */}
      <div aria-hidden className={cx('pointer-events-none absolute top-0 right-0 -z-10 h-80 w-80 rounded-full blur-3xl transition-colors duration-700 lg:right-10', phase === 'idle' ? 'bg-accent/15' : 'bg-accent/30')} />

      {/* The sign-in card: first on phones, on the right on wide screens */}
      <div className="flex w-full animate-fade-up flex-col justify-center rounded-3xl lg:order-2 border border-line bg-surface p-6 text-center shadow-2xl shadow-black/20 sm:p-10">
        <Handshake phase={phase} />

        <p className="mt-7 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">// sign in</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-balance">Welcome to OpenXP</h1>
        <p className="mt-2 text-balance text-muted">New here or coming back, it’s one click.</p>

        <Loop />

        {error && phase === 'idle' && (
          <p role="alert" className="mt-6 flex animate-fade-up items-start gap-2 rounded-xl border border-danger/40 bg-danger-soft p-3 text-left text-sm text-pretty text-danger">
            <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
        )}

        {/* A light sweeps across on hover; after the click it shows what's happening */}
        <a
          href={LOGIN_URL}
          onClick={signIn}
          aria-busy={phase !== 'idle'}
          aria-disabled={phase !== 'idle'}
          className={buttonClass('primary', 'lg', cx('group relative mt-6 w-full overflow-hidden', phase !== 'idle' && 'cursor-progress'))}
        >
          <span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/35 opacity-0 transition-[left,opacity] duration-700 ease-out group-hover:left-[120%] group-hover:opacity-100" />
          {phase === 'idle' ? <GitHubMark className="h-5 w-5" /> : <Loader2 aria-hidden className="h-5 w-5 animate-spin" />}
          {label}
          {phase === 'idle' && <ArrowRight aria-hidden className="h-4 w-4" />}
        </a>
        <p role="status" className="sr-only">
          {phase === 'idle' ? '' : label}
        </p>

        <p className="mt-5 text-xs text-balance text-muted">
          The details are in the{' '}
          <Link to="/privacy" className="font-semibold text-fg underline decoration-line-strong underline-offset-2 transition-colors hover:text-accent hover:decoration-accent">
            Privacy policy
          </Link>{' '}
          and{' '}
          <Link to="/terms" className="font-semibold text-fg underline decoration-line-strong underline-offset-2 transition-colors hover:text-accent hover:decoration-accent">
            Terms
          </Link>
          .
        </p>
      </div>

      {/* What to know before clicking: straight on the page, no box */}
      <section aria-labelledby="trust-title" className="flex animate-fade-up flex-col justify-center lg:order-1">
        <p className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase">// before you click</p>
        <h2 id="trust-title" className="mt-2 text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          Safe, simple and <span className="text-accent">read-only</span>.
        </h2>
        <ul className="mt-6 -mx-3 space-y-1">
          {TRUST.map((t, i) => (
            <li
              key={t.title}
              className={cx('group flex animate-fade-up gap-4 rounded-2xl border border-transparent p-3 transition-colors duration-200 hover:bg-surface/70', t.row)}
              style={{ animationDelay: `${200 + i * 120}ms` } as CSSProperties}
            >
              <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 transition-colors duration-200', t.tile)}>
                <t.icon aria-hidden className="h-4.5 w-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{t.title}</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-pretty text-muted">{t.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
