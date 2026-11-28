import { useEffect, useRef, useState } from 'react'
import { cx } from '../utils/cx'
import { prefersMotion } from '../utils/motion'

const COMMAND = 'git commit -m "level up"'
const TYPE_MS = 45

/**
 * A tiny terminal: types `git commit -m "level up"` once when it scrolls into view, then the commit "earns" XP.
 * With reduced motion (and in tests) it shows the finished line straight away.
 */
export default function CommitLine() {
  const animated = prefersMotion()
  const ref = useRef<HTMLSpanElement>(null)
  const [typed, setTyped] = useState(animated ? 0 : COMMAND.length)
  const [started, setStarted] = useState(!animated)
  const done = typed >= COMMAND.length

  useEffect(() => {
    if (started || !ref.current || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setStarted(true), { threshold: 0.6 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [started])

  useEffect(() => {
    if (!started || done) return
    const id = setTimeout(() => setTyped((n) => n + 1), TYPE_MS)
    return () => clearTimeout(id)
  }, [started, typed, done])

  return (
    <span ref={ref} className="inline-flex items-center gap-2 rounded-lg bg-bg/70 px-3 py-1.5 font-mono text-xs ring-1 ring-line">
      <span aria-hidden className="flex gap-1">
        <span className="h-2 w-2 rounded-full bg-danger/70" />
        <span className="h-2 w-2 rounded-full bg-warn/70" />
        <span className="h-2 w-2 rounded-full bg-success/70" />
      </span>
      <span className="text-accent">$</span>
      {/* The full command sits invisibly underneath, so the chip keeps its width while typing */}
      <span className="grid text-fg" aria-label={COMMAND}>
        <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre">
          {COMMAND}
        </span>
        <span aria-hidden className="col-start-1 row-start-1 inline-flex items-center gap-1 whitespace-pre">
          {COMMAND.slice(0, typed)}
          {!done && <span className="inline-block h-3.5 w-1.5 animate-blink bg-accent" />}
        </span>
      </span>
      {/* +XP keeps its space too, and pops in when the commit is done */}
      <span className={cx('rounded-md bg-xp-soft px-1.5 py-0.5 font-semibold text-xp', done ? 'animate-pop' : 'invisible')}>+XP</span>
    </span>
  )
}
