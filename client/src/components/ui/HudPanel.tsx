import type { CSSProperties, ReactNode } from 'react'
import { cx } from '../../utils/cx'

const CUT = 18
// Two corners cut at 45°, like a plate on a game HUD
const SHAPE = `polygon(${CUT}px 0, 100% 0, 100% calc(100% - ${CUT}px), calc(100% - ${CUT}px) 100%, 0 100%, 0 ${CUT}px)`

/**
 * A HUD plate: a panel with two chamfered corners, a hairline outline, accent marks on the cuts and faint scanlines.
 * The outline is the outer layer showing 1px around the inner one (a border would be clipped away).
 */
export default function HudPanel({ children, className, style, label }: { children: ReactNode; className?: string; style?: CSSProperties; label?: string }) {
  return (
    <section aria-label={label} className="relative bg-line-strong p-px" style={{ clipPath: SHAPE, ...style }}>
      <div className={cx('relative bg-surface', className)} style={{ clipPath: SHAPE }}>
        <span aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'repeating-linear-gradient(0deg, var(--grid) 0 1px, transparent 1px 4px)' }} />
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-accent-soft to-transparent opacity-60" />
        {/* Accent marks along the two cut corners */}
        <svg aria-hidden className="pointer-events-none absolute top-0 left-0 h-[18px] w-[18px]" viewBox="0 0 18 18">
          <line x1="0" y1="18" x2="18" y2="0" className="stroke-accent" strokeWidth="3" />
        </svg>
        <svg aria-hidden className="pointer-events-none absolute right-0 bottom-0 h-[18px] w-[18px]" viewBox="0 0 18 18">
          <line x1="0" y1="18" x2="18" y2="0" className="stroke-accent" strokeWidth="3" />
        </svg>
        <div className="relative">{children}</div>
      </div>
    </section>
  )
}
