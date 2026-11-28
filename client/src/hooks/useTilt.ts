import { useRef, type CSSProperties, type PointerEvent } from 'react'
import { prefersMotion } from '../utils/motion'

/**
 * Pointer → 3D tilt and parallax, written straight to CSS variables on the wrapper (no re-render).
 * Variables: --rx/--ry (tilt), --px/--py (-0.5…0.5 offset), --mx/--my (pointer position, for a sheen).
 * `data-tilt` is "on" while the pointer is over it, so an idle animation can run only when it's "off".
 */
export function useTilt<T extends HTMLElement>(strength = { x: 18, y: 22 }) {
  const ref = useRef<T>(null)
  const animated = prefersMotion()

  function onPointerMove(e: PointerEvent<T>) {
    if (!animated || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    const s = ref.current.style
    s.setProperty('--rx', `${-y * strength.x}deg`)
    s.setProperty('--ry', `${x * strength.y}deg`)
    s.setProperty('--px', `${x}`)
    s.setProperty('--py', `${y}`)
    s.setProperty('--mx', `${(x + 0.5) * 100}%`)
    s.setProperty('--my', `${(y + 0.5) * 100}%`)
    ref.current.dataset.tilt = 'on'
  }
  function onPointerLeave() {
    if (!ref.current) return
    const s = ref.current.style
    ;['--rx', '--ry'].forEach((v) => s.setProperty(v, '0deg'))
    ;['--px', '--py'].forEach((v) => s.setProperty(v, '0'))
    ref.current.dataset.tilt = 'off'
  }

  const style = { '--rx': '0deg', '--ry': '0deg', '--px': 0, '--py': 0, '--mx': '50%', '--my': '30%' } as CSSProperties
  return { animated, bind: { ref, onPointerMove, onPointerLeave, 'data-tilt': 'off', style } }
}
