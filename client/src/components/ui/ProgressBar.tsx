import { cx } from '../../utils/cx'

type Tone = 'accent' | 'xp' | 'level' | 'success' | 'warn' | 'danger'
const FILL: Record<Tone, string> = {
  accent: 'bg-accent',
  xp: 'bg-xp',
  level: 'bg-level',
  success: 'bg-success',
  warn: 'bg-warn',
  danger: 'bg-danger',
}

/** An accessible progress bar that fills in on mount, with an optional moving sheen. */
export default function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'accent',
  size = 'md',
  shimmer = false,
  fillClassName,
  fillTestId,
  ariaValueNow,
}: {
  value: number
  max?: number
  label: string
  tone?: Tone
  size?: 'sm' | 'md' | 'lg'
  shimmer?: boolean
  /** Replaces the tone's fill colour class */
  fillClassName?: string
  fillTestId?: string
  /** Overrides aria-valuenow (defaults to the value, capped at max) */
  ariaValueNow?: number
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  return (
    <div
      className={cx('relative overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line', size === 'sm' ? 'h-1.5' : size === 'md' ? 'h-2.5' : 'h-4')}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={ariaValueNow ?? Math.min(value, max)}
    >
      <div className={cx('relative h-full origin-left animate-bar-fill overflow-hidden rounded-full', fillClassName ?? FILL[tone])} style={{ width: `${pct}%` }} data-testid={fillTestId}>
        {shimmer && pct > 0 && <span aria-hidden className="absolute inset-y-0 left-0 w-1/3 animate-shimmer bg-linear-to-r from-transparent via-white/50 to-transparent" />}
      </div>
    </div>
  )
}
