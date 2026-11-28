import { CircleAlert, CircleCheck, CircleX, type LucideProps } from 'lucide-react'
import type { ComponentType } from 'react'
import type { CheckStatus } from '../../types/admin'
import { cx } from '../../utils/cx'

/** Status colour, icon and word: always shown together, never colour alone. */
export const STATUS: Record<CheckStatus, { label: string; icon: ComponentType<LucideProps>; text: string; soft: string; border: string; dot: string }> = {
  ok: { label: 'Operational', icon: CircleCheck, text: 'text-success', soft: 'bg-success-soft', border: 'border-success/40', dot: 'bg-success' },
  warn: { label: 'Needs attention', icon: CircleAlert, text: 'text-warn', soft: 'bg-warn-soft', border: 'border-warn/50', dot: 'bg-warn' },
  down: { label: 'Down', icon: CircleX, text: 'text-danger', soft: 'bg-danger-soft', border: 'border-danger/50', dot: 'bg-danger' },
}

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

/** "1 h 20 min", "45 min", "30s" */
export function formatDuration(ms: number) {
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`
  const min = Math.round(ms / 60_000)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 48) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`
  return `${Math.round(h / 24)} days`
}

/** Local date and time, short: "Nov 28, 14:05" */
export const formatWhen = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

/** "Thu, Nov 27" from a YYYY-MM-DD (UTC) day */
export const formatDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
