import { useEffect, useRef, useState, type FocusEvent } from 'react'
import { prefersMotion } from '../utils/motion'

/**
 * Steps through `count` items every `interval` ms while the bound element is on screen.
 * Pauses while the pointer or keyboard focus is inside it, and carries on from the current item
 * when the user leaves. Never runs for reduced motion.
 */
export function useAutoCycle<T extends HTMLElement>(count: number, interval: number) {
  const ref = useRef<T>(null)
  const [index, setIndex] = useState(0)
  const [held, setHeld] = useState(false)
  const [inView, setInView] = useState(false)
  const running = inView && !held && count > 1 && prefersMotion()

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!running) return
    const id = setTimeout(() => setIndex((i) => (i + 1) % count), interval)
    return () => clearTimeout(id)
  }, [index, running, count, interval])

  const bind = {
    ref,
    onPointerEnter: () => setHeld(true),
    onPointerLeave: () => setHeld(false),
    onFocus: () => setHeld(true),
    onBlur: (e: FocusEvent<T>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false)
    },
  }
  return { index, select: setIndex, running, bind }
}
