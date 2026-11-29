import type { ReactNode } from 'react'
import { cx } from '../../utils/cx'

/**
 * The app's one tooltip style (browser `title` tooltips aren't used). Wrap the trigger: the bubble appears
 * below it on hover or keyboard focus after a short pause, and hides at once when the pointer leaves.
 * `hidden` turns it off (e.g. while a menu it belongs to is open). Not shown on phones: no hover there.
 */
export default function Tooltip({
  content,
  children,
  hidden = false,
  align = 'center',
  side = 'bottom',
  className,
}: {
  /** Open below the trigger (default) or above it (when something below shouldn't be covered) */
  side?: 'top' | 'bottom'
  content: ReactNode
  children: ReactNode
  hidden?: boolean
  /** Which edge of the trigger the bubble lines up with (use 'end' near the right edge of the screen) */
  align?: 'center' | 'end'
  className?: string
}) {
  return (
    <span className={cx('group/tip relative inline-flex', className)}>
      {children}
      <span
        role="tooltip"
        className={cx(
          'pointer-events-none absolute z-50 w-max max-w-64 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-left text-xs leading-snug text-fg opacity-0 shadow-xl shadow-black/20 transition-all duration-150 max-md:hidden',
          side === 'bottom' ? 'top-full mt-2.5 translate-y-1' : 'bottom-full mb-2.5 -translate-y-1',
          align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0',
          !hidden && 'group-hover/tip:translate-y-0 group-hover/tip:opacity-100 group-hover/tip:delay-300 group-has-[:focus-visible]/tip:translate-y-0 group-has-[:focus-visible]/tip:opacity-100',
        )}
      >
        {/* Little arrow */}
        <span aria-hidden className={cx('absolute h-2 w-2 rotate-45 bg-surface', side === 'bottom' ? '-top-1 border-t border-l border-line' : '-bottom-1 border-r border-b border-line', align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-4')} />
        <span className="relative block">{content}</span>
      </span>
    </span>
  )
}
