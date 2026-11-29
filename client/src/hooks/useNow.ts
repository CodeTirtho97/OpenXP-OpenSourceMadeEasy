import { useSyncExternalStore } from 'react'

const MINUTE = 60_000
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined

/** The current time, rounded down to the minute (stable within a minute, so every render in it agrees). */
const read = () => Math.floor(Date.now() / MINUTE) * MINUTE

/** One shared once-a-minute tick for every component that shows a time; stops when none are on screen. */
function subscribe(listener: () => void) {
  listeners.add(listener)
  timer ??= setInterval(() => listeners.forEach((l) => l()), MINUTE)
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      clearInterval(timer)
      timer = undefined
    }
  }
}

/** The current time (ms, minute precision) for render-time maths like "3 days ago" or "today"; re-renders each minute. */
export function useNow(): number {
  return useSyncExternalStore(subscribe, read, read)
}
