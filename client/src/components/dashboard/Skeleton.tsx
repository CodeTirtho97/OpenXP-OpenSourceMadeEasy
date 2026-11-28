import { cx } from '../../utils/cx'

/** A loading placeholder with a soft light sweeping across it. */
export default function Skeleton({ className, as: As = 'div' }: { className?: string; as?: 'div' | 'li' }) {
  return (
    <As aria-hidden className={cx('relative overflow-hidden rounded-2xl border border-line bg-surface', className)}>
      <span className="absolute inset-0 animate-skeleton bg-linear-to-r from-transparent via-surface-2 to-transparent" />
    </As>
  )
}
