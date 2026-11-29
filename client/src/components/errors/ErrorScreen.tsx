import { useEffect, useEffectEvent, useState, type ComponentType, type CSSProperties } from 'react'
import { Database, Monitor, RefreshCw, Server, Zap, type LucideProps } from 'lucide-react'
import { classifyError, isBackUp, recovers, type Outage, type OutageKind } from '../../api/outage'
import { cx } from '../../utils/cx'
import CopyButton from '../ui/CopyButton'
import { useBareLayout } from '../layout/bareLayout'
import { buttonClass } from '../ui/buttonClass'

type NodeState = 'ok' | 'down' | 'glitch' | 'unknown'
type LinkState = 'ok' | 'broken' | 'unknown'
type Chain = { page: [NodeState, string]; l1: LinkState; server: [NodeState, string]; l2: LinkState; vault: [NodeState, string] }

/** The signal chain for each outage: which piece is down and which link snapped. (A crash draws the crash site.) */
const CHAINS: Record<Exclude<OutageKind, 'crash'>, Chain> = {
  offline: { page: ['down', 'no network'], l1: 'broken', server: ['unknown', 'out of reach'], l2: 'unknown', vault: ['unknown', 'out of reach'] },
  'server-down': { page: ['ok', 'online'], l1: 'broken', server: ['down', 'not answering'], l2: 'unknown', vault: ['unknown', 'out of reach'] },
  'db-down': { page: ['ok', 'online'], l1: 'ok', server: ['ok', 'online'], l2: 'broken', vault: ['down', 'unreachable'] },
  'server-error': { page: ['ok', 'online'], l1: 'ok', server: ['glitch', 'error 500'], l2: 'unknown', vault: ['unknown', 'not checked'] },
}

/** Smoke puffs rising from the wreck: [start x, start y, drift x, delay s] */
const SMOKE: [number, number, number, number][] = [
  [102, 104, -14, 0],
  [106, 102, -6, 1],
  [100, 106, -20, 2],
]

/**
 * The crash picture: a crash site. A little rocket lies nose-down in a crater, its emergency light blinking, smoke
 * curling up from its tail and a small fire at the impact, with debris scattered around and its fall trail overhead.
 */
function CrashSite() {
  return (
    <svg viewBox="0 0 240 170" role="img" aria-label="A rocket crash-landed in a crater, smoking" className="w-full max-w-xs overflow-visible">
      {/* The way it came down */}
      <path d="M18 18Q74 32 100 98" fill="none" className="animate-dash stroke-muted" strokeWidth="1.5" strokeDasharray="4 8" strokeLinecap="round" opacity={0.35} />
      <circle cx="196" cy="26" r="1.5" className="animate-pulse fill-muted" />
      <circle cx="214" cy="52" r="1" className="fill-muted" opacity={0.6} />
      <circle cx="168" cy="14" r="1" className="animate-pulse fill-muted [animation-delay:0.8s]" />

      {/* Smoke from the tail */}
      {SMOKE.map(([x, y, sx, delay]) => (
        <circle
          key={delay}
          cx={x}
          cy={y}
          r="9"
          className="animate-smoke fill-muted [transform-box:fill-box] [transform-origin:center]"
          style={{ '--sx': `${sx}px`, animationDelay: `${delay}s` } as CSSProperties}
        />
      ))}

      {/* The rocket, tipped over so its nose is buried */}
      <g transform="translate(112 118) rotate(150)">
        <path d="M-12 4-23 21l11-4zM12 4l11 17-11-4z" className="fill-accent-soft stroke-accent" strokeWidth="2" strokeLinejoin="round" />
        <path d="M0-34C10-24 12-8 12 14H-12C-12-8-10-24 0-34Z" className="fill-surface stroke-accent" strokeWidth="2.5" strokeLinejoin="round" />
        <circle cy="-10" r="5.5" className="fill-accent-soft stroke-accent" strokeWidth="2" />
        <path d="M-12 4h24" className="stroke-accent" strokeWidth="1.5" opacity={0.6} />
        <rect x="-7" y="14" width="14" height="5" rx="1.5" className="fill-line-strong" />
        {/* Emergency light */}
        <circle cx="6" cy="6" r="2.2" className="animate-blink fill-danger" />
      </g>

      {/* Ground with the crater, drawn over the buried nose */}
      <path d="M8 132H78Q90 124 96 132Q120 146 144 132Q150 124 162 132H232V168H8Z" className="fill-surface-2 stroke-line-strong" strokeWidth="2" strokeLinejoin="round" />
      <path d="M100 140q20 8 40 0" fill="none" className="stroke-line" strokeWidth="1.5" />

      {/* Fire at the impact */}
      <g transform="translate(-3 5)">
        <path d="M134 132c-5-6-2-12 2-16 0 5 4 6 4 10 2-2 2-5 1-7 5 4 6 10 1 13z" className="animate-flicker fill-warn [transform-box:fill-box] [transform-origin:bottom]" />
        <path d="M136 132c-2-3-1-6 1-8 0 3 2 3 2 5 1-1 1-2 1-3 2 2 2 5 0 6z" className="animate-flicker fill-danger [transform-box:fill-box] [transform-origin:bottom] [animation-delay:0.2s]" />
      </g>

      {/* Debris */}
      <rect x="54" y="124" width="8" height="5" rx="1" transform="rotate(-18 58 126)" className="fill-accent-soft stroke-accent" strokeWidth="1.5" />
      <rect x="180" y="125" width="6" height="4" rx="1" transform="rotate(24 183 127)" className="fill-accent-soft stroke-accent" strokeWidth="1.5" />
      <circle cx="170" cy="129" r="1.8" className="fill-line-strong" />
      <circle cx="70" cy="130" r="1.5" className="fill-line-strong" />
    </svg>
  )
}

/** A title and two short lines: what happened, then what it means for the player. */
const COPY: Record<OutageKind, { title: string; lines: [string, string] }> = {
  offline: { title: "You're offline", lines: ['Your device lost its connection.', 'Your progress is safe.'] },
  'server-down': { title: "Can't reach OpenXP", lines: ["Our server isn't answering right now.", 'Your progress is safe.'] },
  'db-down': { title: 'Save vault offline', lines: ["Our server can't reach the database.", 'Your progress is safe.'] },
  'server-error': { title: 'Something went wrong', lines: ['The server hit an error on its side.', 'Reloading usually fixes it.'] },
  crash: { title: 'Crash landing', lines: ['This page went down while loading.', 'Your XP is safe. Reload to relaunch.'] },
}

const NODE_TONE: Record<NodeState, string> = {
  ok: 'border-accent/50 bg-accent-soft text-accent',
  down: 'border-danger/50 bg-danger-soft text-danger',
  glitch: 'border-danger/50 bg-danger-soft text-danger animate-glitch',
  unknown: 'border-dashed border-line-strong text-muted opacity-60',
}

function ChainNode({ icon: Icon, label, state: [state, note] }: { icon: ComponentType<LucideProps>; label: string; state: [NodeState, string] }) {
  return (
    <div className="flex w-20 shrink-0 flex-col items-center gap-2 text-center sm:w-24">
      <div className="relative">
        {state === 'down' && <span aria-hidden className="absolute inset-0 animate-pulse-ring rounded-2xl border-2 border-danger" />}
        <div className={cx('grid h-14 w-14 place-items-center rounded-2xl border-2 sm:h-16 sm:w-16', NODE_TONE[state])}>
          <Icon aria-hidden className="h-6 w-6 sm:h-7 sm:w-7" />
        </div>
      </div>
      <span className="text-xs font-semibold leading-tight">{label}</span>
      <span className={cx('font-mono text-[10px] uppercase tracking-wider', state === 'ok' ? 'text-accent' : state === 'unknown' ? 'text-muted' : 'text-danger')}>
        {note}
      </span>
    </div>
  )
}

/** A connector between two nodes: packets flowing, a snapped wire with a spark, or a faint unknown line. */
function ChainLink({ state }: { state: LinkState }) {
  if (state === 'broken')
    return (
      <div aria-hidden className="relative mt-7 flex h-4 min-w-8 flex-1 items-center sm:mt-8">
        <span className="h-0.5 flex-1 rounded-full bg-danger/60" />
        <span className="w-5 shrink-0" />
        <span className="h-0.5 flex-1 rounded-full bg-danger/25" />
        <Zap className="absolute left-1/2 h-4 w-4 -translate-x-1/2 animate-blink fill-danger text-danger" />
      </div>
    )
  return (
    <div aria-hidden className="relative mt-7 h-4 min-w-8 flex-1 sm:mt-8">
      <span className={cx('absolute inset-x-0 top-1/2 border-t-2', state === 'ok' ? 'border-dashed border-accent/50' : 'border-dotted border-line-strong opacity-60')} />
      {state === 'ok' && <span className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 animate-travel rounded-full bg-accent [animation-duration:1.6s]" />}
    </div>
  )
}

/** You → OpenXP server → Save vault, with the broken piece marked. */
function SignalChain({ chain }: { chain: Chain }) {
  const label = `Connection: you ${chain.page[1]}, OpenXP server ${chain.server[1]}, save vault ${chain.vault[1]}`
  return (
    <div role="img" aria-label={label} className="flex w-full max-w-md items-start">
      <ChainNode icon={Monitor} label="You" state={chain.page} />
      <ChainLink state={chain.l1} />
      <ChainNode icon={Server} label="OpenXP server" state={chain.server} />
      <ChainLink state={chain.l2} />
      <ChainNode icon={Database} label="Save vault" state={chain.vault} />
    </div>
  )
}

/** Watches for the broken piece to come back (network event, or /api/health on a widening interval), then calls onBack. */
function useRecoveryWatch(kind: OutageKind, onBack: () => void) {
  // The countdown starts at 5s for outages that can recover; a different kind of outage starts it over
  const [left, setLeft] = useState<number | null>(recovers(kind) ? 5 : null)
  const [checking, setChecking] = useState(false)
  const [watching, setWatching] = useState(kind)
  if (watching !== kind) {
    setWatching(kind)
    setLeft(recovers(kind) ? 5 : null)
    setChecking(false)
  }
  const notifyBack = useEffectEvent(onBack) // always the latest onBack, without restarting the watch

  useEffect(() => {
    if (!recovers(kind)) return
    let alive = true
    let busy = false
    let attempt = 0
    let n = 5 // matches the starting state above
    const timer = setInterval(async () => {
      if (busy) return
      n -= 1
      if (n > 0) return setLeft(n)
      busy = true
      setChecking(true)
      const back = await isBackUp(kind)
      if (!alive) return
      busy = false
      setChecking(false)
      if (back) {
        clearInterval(timer)
        notifyBack()
        return
      }
      attempt += 1
      n = Math.min(5 + attempt * 5, 30) // 5s, 10s, 15s… up to every 30s
      setLeft(n)
    }, 1000)
    const online = () => kind === 'offline' && notifyBack()
    window.addEventListener('online', online)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener('online', online)
    }
  }, [kind])

  return { left, checking }
}

/**
 * The full-page "something broke" screen. Pass the thrown `error` (or a ready `outage`); it works out whether the
 * player is offline, the server or database is down, or the page crashed, and draws the signal chain to match.
 * The only button is Reload; `onRetry` is what runs when the outage clears on its own (default: reload).
 */
export default function ErrorScreen({ error, outage, onRetry, retrying = false }: { error?: unknown; outage?: Outage; onRetry?: () => void; retrying?: boolean }) {
  useBareLayout()
  const o = outage ?? classifyError(error)
  const copy = COPY[o.kind]
  const retry = onRetry ?? (() => window.location.reload())
  const { left, checking } = useRecoveryWatch(o.kind, retry)
  const busy = retrying || checking

  return (
    <div role="alert" className="mx-auto flex max-w-xl flex-col items-center py-10 text-center sm:py-16">
      {o.kind === 'crash' ? <CrashSite /> : <SignalChain chain={CHAINS[o.kind]} />}

      <h1 className="mt-10 text-2xl font-bold sm:text-3xl">{copy.title}</h1>
      <p className="mt-3 text-muted">
        {copy.lines[0]}
        <br />
        {copy.lines[1]}
      </p>

      <button type="button" onClick={() => window.location.reload()} className={buttonClass('primary', 'md', 'mt-6')}>
        <RefreshCw aria-hidden className="h-4 w-4" />
        Reload
      </button>

      {recovers(o.kind) && (
        <p aria-live="polite" className="mt-4 font-mono text-xs text-muted">
          {busy ? 'Reconnecting…' : o.kind === 'offline' ? 'Reconnects when you are back online' : `Retrying on its own in ${left ?? 5}s`}
        </p>
      )}

      {o.requestId && (
        <p className="mt-4 flex items-center gap-2 font-mono text-xs text-muted">
          Error code <code className="rounded bg-surface-2 px-1.5 py-0.5 text-fg">{o.requestId}</code>
          <CopyButton text={o.requestId} label="Copy" />
        </p>
      )}
    </div>
  )
}
