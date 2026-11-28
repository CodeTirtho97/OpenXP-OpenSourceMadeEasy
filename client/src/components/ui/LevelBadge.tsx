import { cx } from '../../utils/cx'

const SIZE = { sm: 22, md: 44, lg: 76 }

/** A hexagonal level emblem. Decorative: keep the level in nearby text for screen readers. */
export default function LevelBadge({
  level,
  size = 'md',
  locked = false,
  glow = false,
  tone = 'text-level',
  solid = false,
  className,
}: {
  level: number
  size?: keyof typeof SIZE
  locked?: boolean
  glow?: boolean
  /** Text colour class for the emblem (default text-level) */
  tone?: string
  /** Paint an opaque page-coloured hexagon underneath, so lines behind the badge don't show through */
  solid?: boolean
  className?: string
}) {
  const px = SIZE[size]
  return (
    <span aria-hidden className={cx('relative inline-grid shrink-0 place-items-center', locked ? 'text-muted' : tone, className)} style={{ width: px, height: px }}>
      {glow && <span className="absolute inset-1 animate-pulse-ring rounded-full bg-current opacity-30" />}
      <svg viewBox="0 0 40 44" className="absolute inset-0 h-full w-full">
        {solid && <path d="M20 2 37.3 12v20L20 42 2.7 32V12z" className="fill-bg" />}
        <path
          d="M20 2 37.3 12v20L20 42 2.7 32V12z"
          fill="currentColor"
          fillOpacity={locked ? 0.06 : 0.16}
          stroke="currentColor"
          strokeWidth={size === 'sm' ? 3 : 2}
          strokeDasharray={locked ? '4 3' : undefined}
        />
        {size !== 'sm' && <path d="M20 8 32 15v14l-12 7-12-7V15z" fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={1} />}
      </svg>
      <span className={cx('relative font-mono font-bold leading-none', size === 'sm' ? 'text-[10px]' : size === 'md' ? 'text-sm' : 'text-2xl')}>{level}</span>
    </span>
  )
}
