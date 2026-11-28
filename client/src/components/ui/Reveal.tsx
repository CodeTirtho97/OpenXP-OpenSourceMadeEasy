import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cx } from '../../utils/cx'

/** Fades/slides its children in the first time they scroll into view. Visible at once where IntersectionObserver is missing (tests). */
export default function Reveal({
  children,
  className,
  delay = 0,
  as: As = 'div',
  early = false,
}: {
  children: ReactNode
  className?: string
  delay?: number
  as?: 'div' | 'section' | 'li'
  /** Start the reveal just before it scrolls into view, so a fast scroll never lands on an empty gap (app pages) */
  early?: boolean
}) {
  const ref = useRef<HTMLElement>(null)
  const [shown, setShown] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (shown || !ref.current) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { rootMargin: early ? '0px 0px 25% 0px' : '0px 0px -10% 0px' },
    )
    io.observe(ref.current)
    return () => io.disconnect()
  }, [shown, early])
  return (
    <As
      ref={ref as never}
      className={cx('transition-all duration-700 ease-out', shown ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0', className)}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </As>
  )
}
