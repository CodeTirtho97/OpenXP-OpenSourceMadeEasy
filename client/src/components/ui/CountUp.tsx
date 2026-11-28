import { useEffect, useRef, useState } from 'react'
import { prefersMotion } from '../../utils/motion'

/**
 * Counts up to `value` on mount, and from the old value to the new one when it changes (e.g. XP arriving live).
 * Shows the value straight away for reduced motion and in tests.
 */
export default function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(0)
  const from = useRef(0)
  const animated = prefersMotion()
  useEffect(() => {
    if (!animated) return
    let frame = 0
    const start = performance.now()
    const begin = from.current
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const v = Math.round(begin + (value - begin) * (1 - (1 - t) ** 3))
      from.current = v
      setShown(v)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration, animated])
  return <>{(animated ? shown : value).toLocaleString()}</>
}
