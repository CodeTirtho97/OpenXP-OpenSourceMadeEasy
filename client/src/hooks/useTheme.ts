import { useCallback, useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light'
/** What the player picked: a fixed theme, or whatever the operating system uses */
export type ThemePref = Theme | 'system'
const KEY = 'openxp-theme'
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

const systemQuery = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: light)') : null)
const systemTheme = (): Theme => (systemQuery()?.matches ? 'light' : 'dark')

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'system' ? v : 'dark'
  } catch {
    return 'dark'
  }
}

/** The theme is the `dark` class on <html> (index.html sets it before paint; dark is the default). */
const read = (): Theme => (document.documentElement.classList.contains('dark') ? 'dark' : 'light')

function paint(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#07090d' : '#f3efe6')
}

// "Match my system": follow the OS when it switches between light and dark
let following = false
function followSystem(on: boolean) {
  const q = systemQuery()
  if (!q || on === following) return
  following = on
  const onChange = () => {
    if (readPref() !== 'system') return
    paint(systemTheme())
    notify()
  }
  if (on) q.addEventListener('change', onChange)
  // (one listener for the page's lifetime; it ignores changes once the pref isn't "system")
}
if (typeof window !== 'undefined' && readPref() === 'system') followSystem(true)

function setPref(pref: ThemePref) {
  try {
    localStorage.setItem(KEY, pref)
  } catch {
    // Private mode: the choice just won't persist
  }
  if (pref === 'system') followSystem(true)
  paint(pref === 'system' ? systemTheme() : pref)
  notify()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The theme on screen, the player's preference, and ways to change it. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => 'dark' as Theme)
  const pref = useSyncExternalStore(subscribe, readPref, () => 'dark' as ThemePref)
  // The header button flips to the opposite of what's on screen (and leaves "system")
  const toggle = useCallback(() => setPref(read() === 'dark' ? 'light' : 'dark'), [])
  return { theme, pref, setPref, toggle }
}
