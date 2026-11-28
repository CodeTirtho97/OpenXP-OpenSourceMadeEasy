import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from '../../utils/cx'

export const cardClass = 'rounded-2xl border border-line bg-surface p-5 shadow-sm shadow-black/5'

/** The standard panel. `interactive` lifts it on hover (for clickable cards). */
export default function Card({
  as: As = 'section',
  interactive,
  className,
  ...rest
}: HTMLAttributes<HTMLElement> & { as?: 'section' | 'div' | 'li' | 'article'; interactive?: boolean }) {
  return <As className={cx(cardClass, interactive && 'transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lg', className)} {...rest} />
}

/** A small mono "eyebrow" label above headings, styled like a code comment. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('font-mono text-[11px] uppercase tracking-[0.14em] text-muted', className)}>{children}</p>
}
