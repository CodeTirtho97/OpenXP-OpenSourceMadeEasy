import { useEffect, useRef, type SVGProps } from 'react'
import { prefersMotion } from '../../utils/motion'

/** An <svg> whose SMIL animations (<animate>, <animateMotion>) pause when the user prefers reduced motion. */
export default function AnimatedSvg(props: SVGProps<SVGSVGElement>) {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (!prefersMotion()) ref.current?.pauseAnimations?.()
  }, [])
  return <svg ref={ref} aria-hidden {...props} />
}
