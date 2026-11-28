import { useId } from 'react'
import AnimatedSvg from '../ui/AnimatedSvg'

// The middle of the brain (ripples start here)
const BRAIN = { x: 272, y: 120 }
const DUR = 3.6

/** A flow from a source into the front of the brain, and the knowledge chips riding it. */
const FLOWS: { path: string; tone: 'accent' | 'level' | 'xp'; chips: { text: string; begin: number }[] }[] = [
  { path: 'M124 62C168 50 196 80 222 100', tone: 'accent', chips: [{ text: '</>', begin: 0 }, { text: 'md', begin: 1.8 }] },
  { path: 'M124 140C160 140 186 130 210 126', tone: 'level', chips: [{ text: 'git', begin: 0.6 }, { text: '{ }', begin: 2.4 }] },
  { path: 'M124 214C168 214 196 170 220 150', tone: 'xp', chips: [{ text: 'PR', begin: 1.2 }, { text: '#', begin: 3 }] },
]
const STROKE = { accent: 'stroke-accent', level: 'stroke-level', xp: 'stroke-xp' }
const TEXT = { accent: 'fill-accent', level: 'fill-level', xp: 'fill-xp' }

// The brain from the side (front on the left, facing the sources): a bumpy outline of lobes
const BRAIN_SHAPE =
  'M210 140C200 126 204 104 220 98C220 80 238 68 256 72C266 58 290 58 300 70C318 66 334 80 330 98C344 106 344 128 330 136C332 152 316 162 302 156C296 168 276 170 266 160C254 170 232 166 228 154C214 156 204 148 210 140Z'
// The small lobe at the back, and the stem
const CEREBELLUM = 'M300 156C306 168 322 170 328 160C334 150 326 140 318 140'
const STEM = 'M282 162C284 174 282 184 276 194'
// Folds across the surface
const FOLDS = [
  'M224 118C234 110 244 120 254 112',
  'M238 92C244 102 258 98 260 108',
  'M268 78C266 90 280 94 278 106',
  'M292 82C288 94 302 98 300 110',
  'M316 96C310 106 322 114 316 124',
  'M226 140C238 132 250 142 262 134',
  'M276 124C286 118 298 128 310 120',
  'M246 154C254 146 266 152 274 146',
  'M286 140C292 146 304 142 310 148',
]
// Neurons inside the brain, and the links between them (they fire one after another)
const NEURONS = [
  [230, 120],
  [250, 96],
  [276, 88],
  [304, 94],
  [318, 118],
  [266, 118],
  [292, 128],
  [248, 144],
  [280, 150],
] as const
const SYNAPSES = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [1, 5],
  [5, 2],
  [5, 6],
  [6, 3],
  [6, 4],
  [0, 7],
  [7, 5],
  [7, 8],
  [8, 6],
] as const

/** A small source label under each source */
const Label = ({ x, y, children }: { x: number; y: number; children: string }) => (
  <text x={x} y={y} textAnchor="middle" className="fill-muted font-mono text-[8px] uppercase">
    {children}
  </text>
)

/**
 * The Wiki's hero: knowledge from books, web pages and videos flowing into a brain.
 * Little chips (code, git, PRs, docs) travel each path into the brain, whose neurons fire and ripples spread as they arrive.
 */
export default function WikiHeroArt() {
  const id = useId()
  const fill = `${id}-fill`
  const glow = `${id}-glow`
  return (
    <AnimatedSvg viewBox="0 0 360 262" className="w-full max-w-md overflow-visible">
      <defs>
        <linearGradient id={fill} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent-soft)" />
          <stop offset="1" stopColor="var(--level-soft)" />
        </linearGradient>
        <radialGradient id={glow}>
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* ---- Sources ---- */}
      {/* A book */}
      <path d="M75 90C62 84 44 84 30 88V42C44 38 62 38 75 46Z" className="fill-surface stroke-line-strong" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M75 90C88 84 106 84 120 88V42C106 38 88 38 75 46Z" className="fill-surface stroke-line-strong" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M75 46V90" className="stroke-line-strong" strokeWidth="1.5" />
      {[52, 60, 68, 76].map((y, i) => (
        <g key={y}>
          <rect x="38" y={y} width={[28, 22, 30, 18][i]} height="3" rx="1.5" className="fill-line-strong" />
          <rect x="83" y={y} width={[26, 30, 20, 24][i]} height="3" rx="1.5" className="fill-line-strong" />
        </g>
      ))}
      <Label x={75} y={104}>books</Label>

      {/* A web page */}
      <rect x="30" y="114" width="90" height="56" rx="7" className="fill-surface stroke-line-strong" strokeWidth="1.5" />
      <path d="M30 126H120" className="stroke-line-strong" strokeWidth="1.5" />
      {[37, 43, 49].map((x) => (
        <circle key={x} cx={x} cy="120" r="1.8" className="fill-line-strong" />
      ))}
      <rect x="56" y="117.5" width="56" height="5" rx="2.5" className="fill-surface-2" />
      <rect x="38" y="133" width="44" height="6" rx="2" className="fill-accent" opacity="0.7" />
      <rect x="38" y="145" width="72" height="3" rx="1.5" className="fill-line-strong" />
      <rect x="38" y="152" width="60" height="3" rx="1.5" className="fill-line-strong" />
      <rect x="38" y="159" width="66" height="3" rx="1.5" className="fill-line-strong" />
      <Label x={75} y={184}>web pages</Label>

      {/* A video */}
      <rect x="30" y="192" width="90" height="48" rx="7" className="fill-surface stroke-line-strong" strokeWidth="1.5" />
      <circle cx="75" cy="212" r="10" className="fill-xp" />
      <path d="m72 207 8 5-8 5z" className="fill-bg" />
      <rect x="38" y="231" width="74" height="3" rx="1.5" className="fill-line-strong" />
      <rect x="38" y="231" width="30" height="3" rx="1.5" className="fill-xp" />
      <Label x={75} y={254}>videos</Label>

      {/* ---- The flows ---- */}
      {FLOWS.map((f) => (
        <path key={f.path} d={f.path} fill="none" className={`animate-dash ${STROKE[f.tone]}`} strokeWidth="1.5" strokeDasharray="3 6" opacity="0.5" />
      ))}

      {/* ---- The brain ---- */}
      <circle cx={BRAIN.x} cy={BRAIN.y} r="96" fill={`url(#${glow})`}>
        <animate attributeName="r" values="88;100;88" dur={`${DUR / 2}s`} repeatCount="indefinite" />
      </circle>
      {[0, DUR / 2].map((b) => (
        <circle key={b} cx={BRAIN.x} cy={BRAIN.y} r="70" fill="none" className="stroke-accent" strokeWidth="1.5" opacity="0">
          <animate attributeName="r" values="70;100" dur={`${DUR}s`} begin={`${b}s`} repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.45;0" dur={`${DUR}s`} begin={`${b}s`} repeatCount="indefinite" />
        </circle>
      ))}
      <path d={STEM} fill="none" className="stroke-accent" strokeWidth="7" strokeLinecap="round" opacity="0.5" />
      <path d={CEREBELLUM} fill={`url(#${fill})`} className="stroke-accent" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d={BRAIN_SHAPE} fill={`url(#${fill})`} className="stroke-accent" strokeWidth="2.5" strokeLinejoin="round" />
      {FOLDS.map((d) => (
        <path key={d} d={d} fill="none" className="stroke-accent" strokeWidth="1.8" strokeLinecap="round" opacity="0.4" />
      ))}

      {/* Neurons firing */}
      {SYNAPSES.map(([a, b]) => (
        <path key={`${a}-${b}`} d={`M${NEURONS[a][0]} ${NEURONS[a][1]}L${NEURONS[b][0]} ${NEURONS[b][1]}`} className="animate-dash stroke-accent" strokeWidth="1" strokeDasharray="2 3" opacity="0.55" />
      ))}
      {NEURONS.map(([x, y], i) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="6" className="fill-accent" opacity="0">
            <animate attributeName="opacity" values="0;0.5;0" dur="1.2s" begin={`${(i * DUR) / NEURONS.length}s`} repeatCount="indefinite" />
          </circle>
          <circle cx={x} cy={y} r="2.6" className="fill-accent" />
        </g>
      ))}

      {/* Sparks of understanding */}
      {[
        [256, 44, '0s'],
        [336, 70, '0.8s'],
        [344, 162, '1.6s'],
        [214, 182, '2.4s'],
      ].map(([x, y, delay]) => (
        <path key={`${x}${y}`} d={`M${x} ${Number(y) - 6}l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z`} className="animate-pulse fill-xp" style={{ animationDelay: String(delay) }} />
      ))}

      {/* ---- Knowledge chips travelling into the brain ---- */}
      {FLOWS.flatMap((f) =>
        f.chips.map((c) => (
          <g key={`${f.path}-${c.text}`} opacity="0">
            <animateMotion dur={`${DUR}s`} begin={`${c.begin}s`} repeatCount="indefinite" path={f.path} />
            <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.8;1" dur={`${DUR}s`} begin={`${c.begin}s`} repeatCount="indefinite" />
            <animateTransform attributeName="transform" type="scale" values="1;1;0.4" keyTimes="0;0.75;1" additive="sum" dur={`${DUR}s`} begin={`${c.begin}s`} repeatCount="indefinite" />
            <rect x="-13" y="-8" width="26" height="16" rx="8" className={`fill-surface ${STROKE[f.tone]}`} strokeWidth="1.5" />
            <text y="3" textAnchor="middle" className={`${TEXT[f.tone]} font-mono text-[8px] font-bold`}>
              {c.text}
            </text>
          </g>
        )),
      )}
    </AnimatedSvg>
  )
}
