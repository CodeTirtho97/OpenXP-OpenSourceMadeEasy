import { useCallback, useSyncExternalStore } from 'react'

/**
 * "Calmer animations": the `calm` class on <html> stops page motion (fades, pops, sweeps, count-ups) and slows the
 * drawings to 40% (index.css, AnimatedSvg). The device's "reduce motion" setting stops everything. index.html applies it before paint.
 */
const KEY = 'openxp-motion'
const listeners = new Set<() => void>()
const read = () => document.documentElement.classList.contains('calm')

function setCalm(on: boolean) {
  document.documentElement.classList.toggle('calm', on)
  try {
    if (on) localStorage.setItem(KEY, 'calm')
    else localStorage.removeItem(KEY)
  } catch {
    // Private mode: the choice just won't persist
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Reads and sets "Calmer animations", kept in sync across every component. */
export function useCalm() {
  const calm = useSyncExternalStore(subscribe, read, () => false)
  const set = useCallback((on: boolean) => setCalm(on), [])
  return { calm, setCalm: set }
}
