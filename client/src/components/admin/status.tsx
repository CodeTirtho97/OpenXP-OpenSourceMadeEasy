import type { CheckStatus } from '../../types/admin'
import { cx } from '../../utils/cx'
import { STATUS } from './statusFormat'

/** A status light: steady for ok, a slow pulse for warn, a faster one for down. */
export function StatusLight({ status, size = 'sm' }: { status: CheckStatus; size?: 'sm' | 'lg' }) {
  const s = STATUS[status]
  const px = size === 'lg' ? 'h-4 w-4' : 'h-2.5 w-2.5'
  return (
    <span aria-hidden className={cx('relative inline-flex shrink-0', px)}>
      {status !== 'ok' && <span className={cx('absolute inset-0 animate-ping rounded-full opacity-60', s.dot, status === 'warn' && '[animation-duration:2s]')} />}
      <span className={cx('relative inline-flex rounded-full shadow-[0_0_10px_currentColor]', px, s.dot, s.text)} />
    </span>
  )
}
