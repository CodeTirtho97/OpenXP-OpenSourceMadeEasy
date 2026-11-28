import { useId, type ComponentType } from 'react'
import type { LucideProps } from 'lucide-react'
import { cx } from '../../utils/cx'

const HEX = 'M24 2 44.8 14v24L24 50 3.2 38V14z'
const INNER = 'M24 8 39.6 17v18L24 44 8.4 35V17z'

/**
 * A section's emblem: a hexagon tile (the app's level motif) with a gradient in the section's colour, an outline,
 * an inner ring and the icon with a soft glow. When its section is hovered (`group/sec`), the hexagon makes a
 * 60° turn like the logo does, and the icon lifts a little. `tone` is a text colour class (e.g. text-level).
 */
export default function SectionIcon({ icon: Icon, tone }: { icon: ComponentType<LucideProps>; tone: string }) {
  const grad = useId()
  return (
    <span aria-hidden className={cx('relative grid h-[52px] w-12 shrink-0 place-items-center', tone)}>
      <svg viewBox="0 0 48 52" className="absolute inset-0 h-full w-full transition-transform duration-500 ease-out group-hover/sec:rotate-[60deg]">
        <defs>
          <linearGradient id={grad} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.3" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0.05" />
          </linearGradient>
        </defs>
        <path d={HEX} fill={`url(#${grad})`} stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.5" strokeLinejoin="round" />
        <path d={INNER} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1" strokeLinejoin="round" />
      </svg>
      <Icon className="relative h-5 w-5 drop-shadow-[0_0_6px_currentColor] transition-transform duration-300 group-hover/sec:-translate-y-0.5 group-hover/sec:scale-110" strokeWidth={2.2} />
    </span>
  )
}
