import { useEffect, useState } from 'react'
import { prefersMotion } from '../../utils/motion'

/** Counts up to `value` on mount (shows it straight away for reduced motion and in tests). */
export default function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(0)
  const animated = prefersMotion()
  useEffect(() => {
    if (!animated) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      setShown(Math.round(value * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration, animated])
  return <>{(animated ? shown : value).toLocaleString()}</>
}
