import { useId } from 'react'
import { Compass } from 'lucide-react'
import AnimatedSvg from '../ui/AnimatedSvg'
import { buttonClass } from '../ui/buttonClass'

// The scan illustration (viewBox 780 × 230). A grid of repo tiles that runs off both edges (the outer columns fade
// out), a beam sweeping it, and the tiles it finds flying over to become rows of a results list, like Explore shows.
const COLS = 9
const ROWS = 3
const TILE = { w: 50, h: 36, dx: 62, dy: 52, x0: -16, y0: 42 }
const FADE = [0.08, 0.3, 1, 1, 1, 1, 1, 0.3, 0.08] // per column: more repos off to the left and right
const DUR = 9
const SWEEP_END = 0.42
const BEAM = { from: -30, to: 540 }
const LIST = { x: 588, y: 38, w: 176, h: 32, gap: 10 }
const FLY_START = 0.48
const FLY_GAP = 0.07
const FLIGHT = 0.09
const RESET = 0.94
// Tiles the beam finds, in the order they join the list: [col, row, xp, difficulty colour]
const HITS: [number, number, number, string][] = [
  [2, 1, 40, 'fill-success'],
  [3, 0, 20, 'fill-success'],
  [5, 2, 80, 'fill-warn'],
  [6, 1, 40, 'fill-success'],
]
const tileX = (c: number) => TILE.x0 + c * TILE.dx
const tileY = (r: number) => TILE.y0 + r * TILE.dy
const rowY = (i: number) => LIST.y + i * (LIST.h + LIST.gap)
/** When (0–1 of the loop) the beam reaches a tile's centre */
const reach = (c: number) => (SWEEP_END * (tileX(c) + TILE.w / 2 - BEAM.from)) / (BEAM.to - BEAM.from)
const k = (...times: number[]) => times.map((t) => t.toFixed(3)).join(';')
const loop = { dur: `${DUR}s`, repeatCount: 'indefinite' } as const

/** "More above / more below" dots for the list. */
function MoreDots({ y }: { y: number }) {
  return (
    <g>
      {[0, 7, 14].map((d, i) => (
        <circle key={d} cx={LIST.x + LIST.w / 2} cy={y + d} r="2" className="fill-line-strong" opacity={0.75 - i * 0.22} />
      ))}
    </g>
  )
}

/** Repos on a grid; a beam picks out the matches, which fly into a ranked list of missions. Decorative. */
function ScanArt({ className }: { className?: string }) {
  const beam = useId()
  return (
    <AnimatedSvg viewBox="0 0 780 230" className={className}>
      <defs>
        <linearGradient id={beam} x1="0" x2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset="0.85" stopColor="var(--accent)" stopOpacity="0.22" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Repos (the outer columns fade away: there are more beyond the edges) */}
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const c = i % COLS
        const r = Math.floor(i / COLS)
        return (
          <g key={i} transform={`translate(${tileX(c)} ${tileY(r)})`} opacity={FADE[c]}>
            <rect width={TILE.w} height={TILE.h} rx="8" className="fill-surface stroke-line" strokeWidth="1.5" />
            <rect x="8" y="10" width={16 + ((i * 7) % 14)} height="4" rx="2" className="fill-line-strong" />
            <rect x="8" y="20" width={10 + ((i * 5) % 12)} height="3" rx="1.5" className="fill-line" />
          </g>
        )
      })}

      {/* The list: more above, empty slots, more below */}
      <MoreDots y={LIST.y - 26} />
      {HITS.map((_, i) => (
        <rect key={i} x={LIST.x} y={rowY(i)} width={LIST.w} height={LIST.h} rx="8" fill="none" className="stroke-line" strokeWidth="1.5" strokeDasharray="4 4" />
      ))}
      <MoreDots y={rowY(HITS.length) + 2} />

      {/* Rows filling in as their tile lands */}
      {HITS.map(([, , xp, tone], i) => {
        const land = FLY_START + i * FLY_GAP + FLIGHT
        return (
          <g key={`row-${i}`} transform={`translate(${LIST.x} ${rowY(i)})`} opacity="0">
            <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes={k(0, land - 0.005, land + 0.02, RESET, RESET + 0.03, 1)} {...loop} />
            <rect width={LIST.w} height={LIST.h} rx="8" className="fill-surface stroke-line-strong" strokeWidth="1.5" />
            <rect x="0" y="6" width="3" height={LIST.h - 12} rx="1.5" className={tone} />
            <rect x="11" y="8" width="16" height="16" rx="4" className="fill-accent-soft" />
            <rect x="35" y="10" width={62 - i * 6} height="4" rx="2" className="fill-line-strong" />
            <rect x="35" y="19" width={38 + i * 5} height="3" rx="1.5" className="fill-line" />
            <rect x={LIST.w - 52} y="8" width="44" height="16" rx="5" className="fill-xp-soft" />
            <text x={LIST.w - 30} y="19.5" textAnchor="middle" className="fill-xp font-mono" fontSize="9" fontWeight="700">
              {xp} XP
            </text>
          </g>
        )
      })}

      {/* Found tiles: light up as the beam passes, show their XP, then fly into their row */}
      {HITS.map(([c, r, xp], i) => {
        const t = reach(c)
        const leave = FLY_START + i * FLY_GAP
        const land = leave + FLIGHT
        const x = tileX(c)
        const y = tileY(r)
        const tx = LIST.x + 8
        const ty = rowY(i) + (LIST.h - TILE.h * 0.6) / 2
        return (
          <g key={`hit-${i}`}>
            <text x={x + TILE.w / 2} y={y - 6} textAnchor="middle" className="fill-xp font-mono" fontSize="10" fontWeight="700" opacity="0">
              +{xp} XP
              <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes={k(0, t, t + 0.03, leave - 0.02, leave, 1)} {...loop} />
            </text>
            <g opacity="0">
              <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes={k(0, t, t + 0.03, land - 0.01, land + 0.015, 1)} {...loop} />
              <animateTransform
                attributeName="transform"
                type="translate"
                values={`${x} ${y};${x} ${y};${tx} ${ty};${tx} ${ty}`}
                keyTimes={k(0, leave, land, 1)}
                calcMode="spline"
                keySplines="0 0 1 1;0.45 0 0.15 1;0 0 1 1"
                {...loop}
              />
              <animateTransform attributeName="transform" type="scale" additive="sum" values="1;1;0.6;0.6" keyTimes={k(0, leave, land, 1)} {...loop} />
              <rect width={TILE.w} height={TILE.h} rx="8" className="fill-accent-soft stroke-accent" strokeWidth="2" />
              <rect x="8" y="10" width="24" height="4" rx="2" className="fill-accent" />
              <circle cx={TILE.w - 8} cy="8" r="3.5" className="fill-success" />
            </g>
          </g>
        )
      })}

      {/* The beam */}
      <g opacity="0">
        <animate attributeName="opacity" values="1;1;0;0" keyTimes={k(0, SWEEP_END - 0.02, SWEEP_END, 1)} {...loop} />
        <animateTransform attributeName="transform" type="translate" values={`${BEAM.from} 0;${BEAM.to} 0;${BEAM.to} 0`} keyTimes={k(0, SWEEP_END, 1)} {...loop} />
        <rect x="-60" y="26" width="60" height="176" fill={`url(#${beam})`} />
        <line x1="0" y1="26" x2="0" y2="202" className="stroke-accent" strokeWidth="2" strokeLinecap="round" />
      </g>
    </AnimatedSvg>
  )
}

/** Before the first search: the scan illustration and a short line pointing to the search panel. No controls. */
export function StartHere() {
  return (
    <section aria-labelledby="start-title" className="flex animate-fade-up flex-col items-center py-6 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// ready to scan</p>
      <h2 id="start-title" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
        Your mission board is <span className="text-accent">waiting</span>
      </h2>
      <p className="mt-3 max-w-md text-sm text-muted">We scan GitHub and line up the open issues that fit your level.</p>
      <div className="mt-10 w-full max-w-3xl animate-fade-up" style={{ animationDelay: '350ms' }}>
        <ScanArt className="h-auto w-full" />
      </div>
    </section>
  )
}

/** A treasure map with a magnifier gliding over it; issues only show up inside the lens. */
function MapSearch({ className }: { className?: string }) {
  const lens = useId()
  // The lens wanders the map in a smooth loop (offsets from its start point)
  const route = 'M0 0 C40 -10 90 -4 98 14 S112 60 80 64 S20 76 8 50 S-8 10 0 0'
  const glide = <animateMotion dur="10s" repeatCount="indefinite" path={route} />
  return (
    <AnimatedSvg viewBox="0 0 200 140" className={className}>
      <defs>
        <clipPath id={lens}>
          <circle cx="44" cy="40" r="19">
            {glide}
          </circle>
        </clipPath>
      </defs>
      {/* The map */}
      <rect x="4" y="4" width="192" height="132" rx="12" className="fill-surface-2 stroke-line-strong" strokeWidth="1.5" />
      {[40, 80, 120, 160].map((x) => (
        <line key={`v${x}`} x1={x} y1="8" x2={x} y2="132" className="stroke-line" strokeWidth="0.6" strokeDasharray="2 3" />
      ))}
      {[46, 94].map((y) => (
        <line key={`h${y}`} x1="8" y1={y} x2="192" y2={y} className="stroke-line" strokeWidth="0.6" strokeDasharray="2 3" />
      ))}
      <path d="M22 30 C40 14 74 20 82 38 S70 78 46 72 S12 50 22 30Z" className="fill-accent-soft stroke-accent/50" strokeWidth="1.2" />
      <path d="M112 64 C130 46 170 52 176 76 S160 120 132 116 S100 86 112 64Z" className="fill-level-soft stroke-level/50" strokeWidth="1.2" />
      <path d="M60 60 C80 90 100 96 120 84 S150 70 150 92" fill="none" className="stroke-xp" strokeWidth="1.6" strokeDasharray="3 4" />
      <g className="stroke-xp" strokeWidth="2.2" strokeLinecap="round">
        <line x1="145" y1="87" x2="155" y2="97" />
        <line x1="155" y1="87" x2="145" y2="97" />
      </g>
      {/* Compass rose */}
      <g transform="translate(176 24)">
        <circle r="9" fill="none" className="stroke-line-strong" strokeWidth="1" />
        <path d="M0 -7 L2.5 0 L0 7 L-2.5 0Z" className="fill-muted" />
      </g>
      {/* Hidden issues: only visible through the lens */}
      <g clipPath={`url(#${lens})`}>
        <rect x="4" y="4" width="192" height="132" className="fill-bg" opacity="0.55" />
        {[
          [40, 34],
          [62, 52],
          [96, 46],
          [130, 70],
          [146, 104],
          [84, 92],
          [30, 58],
          [118, 30],
        ].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <circle r="4.5" className={i % 3 === 0 ? 'fill-xp' : 'fill-success'} />
            <circle r="1.6" className="fill-bg" />
          </g>
        ))}
      </g>
      {/* The magnifier */}
      <g>
        {glide}
        <g transform="translate(44 40)">
          <circle r="19" fill="none" className="stroke-fg" strokeWidth="3.5" />
          <path d="M-11 -9 A14 14 0 0 1 -2 -14" fill="none" className="stroke-fg" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
          <line x1="14" y1="14" x2="27" y2="27" className="stroke-fg" strokeWidth="6" strokeLinecap="round" />
        </g>
      </g>
    </AnimatedSvg>
  )
}

/** A search nobody has run yet: nothing cached, so scouting it fetches it. */
export function NotFetchedYet({ onSearch, disabled }: { onSearch: () => void; disabled: boolean }) {
  return (
    <section className="flex animate-fade-up flex-col items-center gap-x-10 gap-y-5 py-4 text-center sm:flex-row sm:text-left">
      <MapSearch className="h-36 w-52 shrink-0" />
      <div className="flex-1">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// uncharted territory</p>
        <p className="mt-1 text-2xl font-bold tracking-tight">Nobody has mapped this one yet.</p>
        <p className="mt-1 max-w-md text-sm text-muted">No results for this search yet. Scout it and we'll chart the open issues for you.</p>
      </div>
      <button type="button" onClick={onSearch} disabled={disabled} className={buttonClass('primary', 'md')}>
        <Compass aria-hidden className="h-4 w-4" /> Scout it now
      </button>
    </section>
  )
}
