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
  className,
}: {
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
          'pointer-events-none absolute top-full z-50 mt-2.5 w-max max-w-64 translate-y-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-left text-xs leading-snug text-fg opacity-0 shadow-xl shadow-black/20 transition-all duration-150 max-md:hidden',
          align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0',
          !hidden && 'group-hover/tip:translate-y-0 group-hover/tip:opacity-100 group-hover/tip:delay-300 group-has-[:focus-visible]/tip:translate-y-0 group-has-[:focus-visible]/tip:opacity-100',
        )}
      >
        {/* Little arrow */}
        <span aria-hidden className={cx('absolute -top-1 h-2 w-2 rotate-45 border-t border-l border-line bg-surface', align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-4')} />
        <span className="relative block">{content}</span>
      </span>
    </span>
  )
}
