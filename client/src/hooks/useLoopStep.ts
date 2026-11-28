import { useEffect, useRef, useState } from 'react'
import { prefersMotion } from '../utils/motion'

/**
 * Counts 0 → max, one step every `stepMs`, holds at max for `holdMs`, then starts again. Only runs while
 * the bound element is on screen; for reduced motion (and in tests) it sits at max.
 */
export function useLoopStep<T extends HTMLElement>(max: number, stepMs: number, holdMs: number) {
  const ref = useRef<T>(null)
  const animated = prefersMotion()
  const [step, setStep] = useState(animated ? 0 : max)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.5 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!animated || !inView) return
    const id = setTimeout(() => setStep((s) => (s >= max ? 0 : s + 1)), step >= max ? holdMs : stepMs)
    return () => clearTimeout(id)
  }, [animated, inView, step, max, stepMs, holdMs])

  return { ref, step: animated ? step : max }
}
