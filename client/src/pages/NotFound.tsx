import { useLocation } from 'react-router'
import { useBareLayout } from '../components/layout/bareLayout'

// Centre of the "0" (the OpenXP hex) in the SVG's own units; rotations turn around it
const CX = 180
const CY = 78
const ORIGIN = { transformOrigin: `${CX}px ${CY}px` }

/** "404" where the zero is the OpenXP hex: it floats while a dashed ring turns and an XP orb circles, searching. */
function Lost404() {
  return (
    <svg viewBox="0 0 360 160" aria-hidden className="w-full max-w-sm">
      <text x="70" y="124" textAnchor="middle" className="fill-accent-soft stroke-accent font-mono text-[128px] font-bold" strokeWidth="2">
        4
      </text>
      <text x="290" y="124" textAnchor="middle" className="fill-accent-soft stroke-accent font-mono text-[128px] font-bold" strokeWidth="2">
        4
      </text>

      {/* Shadow under the floating hex */}
      <ellipse cx={CX} cy="150" rx="30" ry="4" className="animate-pulse fill-accent" opacity={0.18} />

      <g className="animate-float">
        {/* Search ring, slowly turning */}
        <circle cx={CX} cy={CY} r="56" fill="none" className="animate-spin stroke-accent [animation-duration:18s]" style={ORIGIN} strokeWidth="1.5" strokeDasharray="2 8" strokeLinecap="round" opacity={0.6} />
        {/* XP orb circling the ring */}
        <g className="animate-spin [animation-duration:5s]" style={ORIGIN}>
          <circle cx={CX} cy={CY - 56} r="7" className="fill-accent" opacity={0.2} />
          <circle cx={CX} cy={CY - 56} r="4" className="fill-accent" />
        </g>
        {/* The hex */}
        <path d="M180 38 214.6 58v40L180 118 145.4 98V58z" className="fill-accent-soft stroke-accent" strokeWidth="3" strokeLinejoin="round" />
        <path d="m167 68-10 10 10 10M193 68l10 10-10 10M185 63l-10 30" fill="none" className="stroke-accent" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

/** Any URL that isn't a page: just says so (the layout hides its links here; the logo still goes home). */
export default function NotFound() {
  useBareLayout()
  const { pathname } = useLocation()
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-10 text-center sm:py-16">
      <Lost404 />
      <h1 className="mt-8 text-2xl font-bold sm:text-3xl">Page not found</h1>
      <p className="mt-3 text-muted">
        Nothing lives at <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-sm break-all text-fg">{pathname}</code>.
        <br />
        Check the URL for a typo and try again.
      </p>
    </div>
  )
}
