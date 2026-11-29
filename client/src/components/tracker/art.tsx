import type { ReactNode } from 'react'
import { cx } from '../../utils/cx'
import AnimatedSvg from '../ui/AnimatedSvg'

/** Small line glyphs for each step, drawn around 0,0 (stroke them) */
const GLYPHS: Record<'asked' | 'goAhead' | 'pr' | 'review', ReactNode> = {
  asked: <path d="M-6-5h12a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H-1l-4 3v-3h-1a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z" />,
  goAhead: <path d="m-5 0 3.5 3.5L5-4" />,
  pr: (
    <>
      <circle cx="-4" cy="-5" r="1.8" />
      <circle cx="-4" cy="5" r="1.8" />
      <circle cx="5" cy="5" r="1.8" />
      <path d="M-4-3v6M5 3v-4a3 3 0 0 0-3-3H-1M1-6l-2 2 2 2" />
    </>
  ),
  review: (
    <>
      <path d="M-7 0c2-4 4.5-5.5 7-5.5S5 -4 7 0c-2 4-4.5 5.5-7 5.5S-5 4-7 0z" />
      <circle r="2" />
    </>
  ),
}

/** A checkered flag: `cols` × `rows` squares of `size`, starting at x,y */
function Checks({ x, y, cols, rows, size }: { x: number; y: number; cols: number; rows: number; size: number }) {
  return (
    <>
      {Array.from({ length: cols * rows }, (_, i) => {
        const c = i % cols
        const r = Math.floor(i / cols)
        return <rect key={i} x={x + c * size} y={y + r * size} width={size} height={size} className={(c + r) % 2 ? 'fill-bg' : 'fill-fg'} />
      })}
    </>
  )
}

// ---- The hero: a PR race ------------------------------------------------------------------------------

const DUR = '6s'
const START = 44
const FINISH = 300
const GATES = [
  { x: 112, glyph: 'asked' as const, label: 'asked' },
  { x: 172, glyph: 'goAhead' as const, label: 'go-ahead' },
  { x: 232, glyph: 'review' as const, label: 'review' },
]
const TRACK_TOP = 40
const LANE_H = 44
const COUNTER = { x: 326, y: 16 }

type Racer = {
  y: number
  pr: string
  xp: number
  tone: 'accent' | 'level' | 'success'
  /** Where the loop starts for this lane, so the three finish at different moments */
  begin: string
  /** x positions and when it gets there (stops at each gate, then the finish, then rolls off) */
  xs: string
  times: string
  /** When it crosses the finish line (fraction of the loop) */
  finish: number
  /** Stalls at review with changes asked */
  stall?: [number, number]
}

const RACERS: Racer[] = [
  { y: 62, pr: '#42', xp: 40, tone: 'accent', begin: '0s', xs: `${START};112;112;172;172;232;232;${FINISH};330;330`, times: '0;0.15;0.21;0.33;0.39;0.51;0.57;0.78;0.86;1', finish: 0.78 },
  {
    y: 106,
    pr: '#17',
    xp: 95,
    tone: 'level',
    begin: '-2s',
    xs: `${START};112;112;172;172;232;232;${FINISH};330;330`,
    times: '0;0.11;0.15;0.25;0.29;0.38;0.64;0.8;0.88;1',
    finish: 0.8,
    stall: [0.38, 0.64],
  },
  { y: 150, pr: '#88', xp: 25, tone: 'success', begin: '-4s', xs: `${START};112;112;172;172;232;232;${FINISH};330;330`, times: '0;0.13;0.18;0.29;0.34;0.46;0.51;0.72;0.8;1', finish: 0.72 },
]
const FILL = { accent: 'fill-accent', level: 'fill-level', success: 'fill-success' }
const STROKE = { accent: 'stroke-accent', level: 'stroke-level', success: 'stroke-success' }

/** One racer: a PR pill rolling down its lane, pausing at each gate, then crossing the line for its XP. */
function Racer({ r }: { r: Racer }) {
  const f = r.finish
  return (
    <g>
      <g>
        <animateTransform attributeName="transform" type="translate" values={r.xs.split(';').map((x) => `${x} ${r.y}`).join(';')} keyTimes={r.times} dur={DUR} begin={r.begin} repeatCount="indefinite" />
        <animate attributeName="opacity" values="0;1;1;0;0" keyTimes={`0;0.04;${f + 0.04};${f + 0.08};1`} dur={DUR} begin={r.begin} repeatCount="indefinite" />
        {/* Speed lines */}
        <path d="M-32-5h-12M-30 2h-16M-34 8h-8" className={STROKE[r.tone]} strokeWidth="2" strokeLinecap="round" opacity="0.4" />
        {/* Changes asked: an amber ring blinking while it waits at review */}
        {r.stall && (
          <rect x="-29" y="-15" width="58" height="30" rx="15" fill="none" className="stroke-warn" strokeWidth="2.5" opacity="0">
            <animate
              attributeName="opacity"
              values="0;0;1;0.2;1;0.2;1;0;0"
              keyTimes={`0;${r.stall[0]};${r.stall[0] + 0.04};${r.stall[0] + 0.09};${r.stall[0] + 0.14};${r.stall[0] + 0.19};${r.stall[1] - 0.03};${r.stall[1]};1`}
              dur={DUR}
              begin={r.begin}
              repeatCount="indefinite"
            />
          </rect>
        )}
        <rect x="-25" y="-11" width="50" height="22" rx="11" className={FILL[r.tone]} />
        <g transform="translate(-13 0) scale(0.8)" fill="none" className="stroke-bg" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {GLYPHS.pr}
        </g>
        <text x="-2" y="3.5" className="fill-bg font-mono text-[10px] font-bold">
          {r.pr}
        </text>
      </g>

      {/* At the line: a burst, the XP popping up, and a coin flying to the counter */}
      <circle cx={FINISH + 6} cy={r.y} r="6" fill="none" className={STROKE[r.tone]} strokeWidth="2" opacity="0">
        <animate attributeName="r" values="6;6;22;22" keyTimes={`0;${f};${f + 0.08};1`} dur={DUR} begin={r.begin} repeatCount="indefinite" />
        <animate attributeName="opacity" values="0;0;0.8;0;0" keyTimes={`0;${f};${f + 0.01};${f + 0.08};1`} dur={DUR} begin={r.begin} repeatCount="indefinite" />
      </circle>
      <text x={FINISH - 52} y={r.y - 14} className="fill-xp font-mono text-[11px] font-bold" opacity="0">
        +{r.xp} XP
        <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes={`0;${f};${f + 0.02};${f + 0.12};${f + 0.16};1`} dur={DUR} begin={r.begin} repeatCount="indefinite" />
        <animateTransform attributeName="transform" type="translate" values="0 4;0 4;0 -6;0 -6" keyTimes={`0;${f};${f + 0.12};1`} dur={DUR} begin={r.begin} repeatCount="indefinite" />
      </text>
      <circle r="4" className="fill-xp stroke-bg" strokeWidth="1.5" opacity="0">
        <animateMotion
          path={`M${FINISH + 6} ${r.y}Q${FINISH + 10} ${COUNTER.y + 10} ${COUNTER.x} ${COUNTER.y}`}
          keyPoints="0;0;1;1"
          keyTimes={`0;${f + 0.02};${f + 0.14};1`}
          calcMode="linear"
          dur={DUR}
          begin={r.begin}
          repeatCount="indefinite"
        />
        <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes={`0;${f + 0.02};${f + 0.03};${f + 0.13};${f + 0.14};1`} dur={DUR} begin={r.begin} repeatCount="indefinite" />
      </circle>
      {/* The counter blinks as the coin lands */}
      <g transform={`translate(${COUNTER.x} ${COUNTER.y})`}>
      <rect x="-26" y="-10" width="52" height="20" rx="10" className="fill-xp" opacity="0">
        <animate attributeName="opacity" values="0;0;0.4;0;0" keyTimes={`0;${f + 0.135};${f + 0.145};${f + 0.2};1`} dur={DUR} begin={r.begin} repeatCount="indefinite" />
      </rect>
      <rect x="-26" y="-10" width="52" height="20" rx="10" fill="none" className="stroke-xp" strokeWidth="2" opacity="0">
        <animate attributeName="opacity" values="0;0;1;0;0" keyTimes={`0;${f + 0.135};${f + 0.145};${f + 0.22};1`} dur={DUR} begin={r.begin} repeatCount="indefinite" />
        <animateTransform attributeName="transform" type="scale" values="1;1;1.25;1.25" keyTimes={`0;${f + 0.135};${f + 0.22};1`} dur={DUR} begin={r.begin} repeatCount="indefinite" />
      </rect>
      </g>
    </g>
  )
}

/**
 * The Tracker's hero: a PR race. Three pull requests race down their lanes, stopping at the gates every contribution
 * passes (asked, go-ahead, review), one held up at review with changes asked, and each one that crosses the merge
 * line pops its XP and sends a coin into the XP counter.
 */
export function PrRaceArt({ className }: { className?: string }) {
  const bottom = TRACK_TOP + LANE_H * 3
  return (
    <AnimatedSvg viewBox="0 0 360 214" className={cx('w-full overflow-visible', className)}>
      {/* XP counter the coins fly into */}
      <g transform={`translate(${COUNTER.x} ${COUNTER.y})`}>
        <rect x="-26" y="-10" width="52" height="20" rx="10" className="fill-xp-soft stroke-xp" strokeWidth="1.5" />
        <path d="M-15-5-19 1h4l-2 5 6-7h-4l2-4z" className="fill-xp" />
        <text x="-6" y="3.5" className="fill-xp font-mono text-[10px] font-bold">
          XP
        </text>
      </g>

      {/* The track: three lanes */}
      <rect x="12" y={TRACK_TOP} width="336" height={LANE_H * 3} rx="14" className="fill-surface-2 stroke-line-strong" strokeWidth="1.5" />
      {[1, 2].map((i) => (
        <path key={i} d={`M20 ${TRACK_TOP + i * LANE_H}H340`} className="stroke-line-strong" strokeWidth="1.5" strokeDasharray="10 8" />
      ))}
      <path d={`M${START - 18} ${TRACK_TOP + 4}V${bottom - 4}`} className="stroke-muted" strokeWidth="2" opacity="0.5" />
      <text x={START - 18} y={bottom + 16} textAnchor="middle" className="fill-muted font-mono text-[8px] uppercase">
        claim
      </text>

      {/* Gates every contribution passes */}
      {GATES.map((g) => (
        <g key={g.x}>
          <path d={`M${g.x} ${TRACK_TOP + 2}V${bottom - 2}`} className="stroke-accent" strokeWidth="1.5" strokeDasharray="3 4" opacity="0.45" />
          <g transform={`translate(${g.x} ${TRACK_TOP - 14})`}>
            <circle r="10" className="fill-surface stroke-accent" strokeWidth="1.5" />
            <g fill="none" className="stroke-accent" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" transform="scale(0.8)">
              {GLYPHS[g.glyph]}
            </g>
          </g>
          <text x={g.x} y={bottom + 16} textAnchor="middle" className="fill-muted font-mono text-[8px] uppercase">
            {g.label}
          </text>
        </g>
      ))}

      {/* The merge line */}
      <Checks x={FINISH} y={TRACK_TOP + 2} cols={2} rows={Math.floor((LANE_H * 3 - 4) / 6)} size={6} />
      <text x={FINISH + 6} y={bottom + 16} textAnchor="middle" className="fill-success font-mono text-[8px] font-bold uppercase">
        merge
      </text>

      {RACERS.map((r) => (
        <Racer key={r.pr} r={r} />
      ))}
    </AnimatedSvg>
  )
}

/** A trophy cup in the XP colour. */
export function TrophyCup({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 44" aria-hidden className={cx('h-11 w-10', className)}>
      <path d="M10 6h20v8a10 10 0 0 1-20 0z" className="fill-xp-soft stroke-xp" strokeWidth="2" strokeLinejoin="round" />
      <path d="M10 9H5v3a6 6 0 0 0 6 6M30 9h5v3a6 6 0 0 1-6 6" fill="none" className="stroke-xp" strokeWidth="2" strokeLinecap="round" />
      <path d="M20 24v8M13 38h14l-2-6H15z" className="fill-xp stroke-xp" strokeWidth="2" strokeLinejoin="round" />
      <path d="m20 9 1.5 3 3.3.4-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.4z" className="fill-xp" />
    </svg>
  )
}

/**
 * Racing, empty: the start lights count down over an empty grid slot. Three reds come on one by one, all go green,
 * then it starts over: the race is ready the moment you claim an issue.
 */
export function EmptyStartArt() {
  const LOOP = '4s'
  // Each light: when it turns red (as a share of the loop); all three turn green at 0.6 and go dark at 0.9
  const reds = [0.1, 0.25, 0.4]
  return (
    <AnimatedSvg viewBox="0 0 200 110" className="h-24 w-auto">
      {/* The gantry */}
      <rect x="52" y="8" width="96" height="32" rx="8" className="fill-surface-2 stroke-line-strong" strokeWidth="1.5" />
      <path d="M62 40v8M138 40v8" className="stroke-line-strong" strokeWidth="2" strokeLinecap="round" />
      {reds.map((t, i) => (
        <g key={i}>
          <circle cx={72 + i * 28} cy="24" r="8" className="fill-bg stroke-line-strong" strokeWidth="1.5" />
          {/* Red from its turn until the go, then green until the reset (discrete: values switch at each key time) */}
          <circle cx={72 + i * 28} cy="24" r="7" className="fill-danger" opacity="0">
            <animate attributeName="opacity" values="0;1;0" keyTimes={`0;${t};0.6`} calcMode="discrete" dur={LOOP} repeatCount="indefinite" />
          </circle>
          <circle cx={72 + i * 28} cy="24" r="7" className="fill-success" opacity="0">
            <animate attributeName="opacity" values="0;1;0" keyTimes="0;0.6;0.9" calcMode="discrete" dur={LOOP} repeatCount="indefinite" />
          </circle>
        </g>
      ))}
      {/* The start line and your empty slot on the grid */}
      <Checks x={20} y={66} cols={20} rows={2} size={8} />
      <rect x="74" y="82" width="52" height="22" rx="6" fill="none" className="stroke-accent" strokeWidth="1.5" strokeDasharray="4 4" />
      <text x="100" y="97" textAnchor="middle" className="fill-accent font-mono" fontSize="9" fontWeight="700">
        YOU
      </text>
    </AnimatedSvg>
  )
}

/** Finished, empty: a podium waiting for its first trophy, the outline of the cup twinkling on the top step. */
export function EmptyPodiumArt() {
  return (
    <AnimatedSvg viewBox="0 0 200 110" className="h-24 w-auto">
      {/* Steps: 2 | 1 | 3 */}
      {[
        [40, 66, 2],
        [80, 50, 1],
        [120, 74, 3],
      ].map(([x, y, n]) => (
        <g key={n}>
          <rect x={x} y={y} width="40" height={106 - y} rx="3" className={n === 1 ? 'fill-xp-soft stroke-xp/60' : 'fill-surface-2 stroke-line-strong'} strokeWidth="1.5" />
          <text x={x + 20} y={y + 15} textAnchor="middle" className={cx('font-mono', n === 1 ? 'fill-xp' : 'fill-muted')} fontSize="11" fontWeight="700">
            {n}
          </text>
        </g>
      ))}
      {/* The cup, not won yet: a dashed outline that breathes */}
      <g transform="translate(86 6)">
        <g>
          <animate attributeName="opacity" values="0.45;1;0.45" dur="2.6s" repeatCount="indefinite" />
          <path d="M8 4h12v6a6 6 0 0 1-12 0z" fill="none" className="stroke-xp" strokeWidth="1.5" strokeDasharray="3 2" strokeLinejoin="round" />
          <path d="M8 6H4v2a4 4 0 0 0 4 4M20 6h4v2a4 4 0 0 1-4 4" fill="none" className="stroke-xp" strokeWidth="1.5" strokeDasharray="3 2" strokeLinecap="round" />
          <path d="M14 16v6M9 30h10l-1.5-6h-7z" fill="none" className="stroke-xp" strokeWidth="1.5" strokeDasharray="3 2" strokeLinejoin="round" />
        </g>
      </g>
      {/* Twinkles */}
      {[
        [76, 14, 0],
        [124, 24, 1.3],
      ].map(([x, y, at]) => (
        <path key={x} d={`M${x} ${y - 5}l1.2 3.8 3.8 1.2-3.8 1.2-1.2 3.8-1.2-3.8-3.8-1.2 3.8-1.2z`} className="fill-xp" opacity="0">
          <animate attributeName="opacity" values="0;1;0" keyTimes="0;0.2;0.45" dur="2.6s" begin={`${at}s`} repeatCount="indefinite" />
        </path>
      ))}
    </AnimatedSvg>
  )
}

/**
 * Retired, empty: a branch that runs into a traffic cone, a small flag swaying on it. Retired races are the ones that
 * stopped there (closed without your merge); none have yet.
 */
export function EmptyConeArt() {
  return (
    <AnimatedSvg viewBox="0 0 200 110" className="h-24 w-auto">
      {/* main, and a branch that forks off and stops short */}
      <path d="M10 92H190" className="stroke-line-strong" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M30 92C30 70 44 60 64 60H118" fill="none" className="stroke-line-strong" strokeWidth="2" strokeDasharray="4 5" strokeLinecap="round" />
      {[64, 92].map((x) => (
        <circle key={x} cx={x} cy="60" r="5" className="fill-surface stroke-line-strong" strokeWidth="1.5" />
      ))}
      {/* The cone */}
      <path d="M122 82 L134 38 L146 82 Z" className="fill-warn-soft stroke-warn" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M126.5 66h15M129.5 54h9" className="stroke-warn" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
      <rect x="116" y="82" width="36" height="5" rx="2" className="fill-warn" opacity="0.8" />
      {/* A small flag on top, swaying */}
      <g>
        <animateTransform attributeName="transform" type="rotate" values="-6 134 38;6 134 38;-6 134 38" dur="2.8s" repeatCount="indefinite" />
        <path d="M134 38V16" className="stroke-muted" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M134 16h16l-4 5 4 5h-16z" className="fill-surface-2 stroke-muted" strokeWidth="1.2" strokeLinejoin="round" />
      </g>
    </AnimatedSvg>
  )
}
