import { useEffect, useRef, type SVGProps } from 'react'
import { CALM_RATE, calmMotion, reducedMotion } from '../../utils/motion'

/**
 * An <svg> whose SMIL animations (<animate>, <animateMotion>) follow the motion settings:
 * paused when the device asks for reduced motion, and played at 40% speed with "Calmer animations"
 * (we pause the SVG's own clock and move it forward ourselves, slower).
 */
export default function AnimatedSvg(props: SVGProps<SVGSVGElement>) {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = ref.current
    if (!svg?.pauseAnimations) return
    if (reducedMotion()) {
      svg.pauseAnimations()
      return
    }
    if (!calmMotion()) return
    svg.pauseAnimations()
    const base = svg.getCurrentTime()
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      svg.setCurrentTime(base + ((now - start) / 1000) * CALM_RATE)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  return <svg ref={ref} aria-hidden {...props} />
}
