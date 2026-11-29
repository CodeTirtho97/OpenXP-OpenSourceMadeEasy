import { lazy, type ComponentType } from 'react'

const RELOAD_KEY = 'openxp:chunk-reload'
const preloaders: (() => Promise<unknown>)[] = []

/**
 * React.lazy for a page, so the first screen downloads only what it needs.
 * After a deploy, a tab still running the old build asks for chunk files that no longer exist:
 * reload once to pick up the new build instead of showing the error page (the flag stops a reload loop).
 * `preload: false` keeps a page out of preloadPages() (Admin: regular players never need its code).
 */
export function lazyPage<T extends ComponentType<object>>(load: () => Promise<{ default: T }>, { preload = true } = {}) {
  let pending: Promise<{ default: T }> | undefined
  // Preload and the real render share one download; a failed download is forgotten so the next try starts fresh
  const once = () =>
    (pending ??= load().catch((err: unknown) => {
      pending = undefined
      throw err
    }))
  if (preload) preloaders.push(once)
  return lazy(() =>
    once().then(
      (mod) => {
        sessionStorage.removeItem(RELOAD_KEY)
        return mod
      },
      (err: unknown) => {
        if (!sessionStorage.getItem(RELOAD_KEY)) {
          sessionStorage.setItem(RELOAD_KEY, '1')
          window.location.reload()
          return new Promise<never>(() => undefined) // the page is reloading
        }
        throw err
      },
    ),
  )
}

/**
 * Once the first page has loaded and the browser is idle, quietly fetch the other pages' code,
 * so moving between pages is instant and their entrance animations play without a blank pause.
 * Skipped when the browser asks to save data. Failures are ignored (the page simply loads on first visit).
 */
export function preloadPages() {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (conn?.saveData) return
  const run = () => preloaders.forEach((p) => void p().catch(() => undefined))
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}
