import { Zap } from 'lucide-react'
import { cx } from '../../utils/cx'

/** "20 XP" with a spark, in the XP colour. The visible text stays "<n> XP". */
export default function XpTag({ points, className, testId }: { points: number; className?: string; testId?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-md bg-xp-soft px-1.5 py-0.5 font-mono text-xs font-bold text-xp', className)} data-testid={testId}>
      <Zap aria-hidden className="h-3 w-3 fill-current" />
      {points} XP
    </span>
  )
}
