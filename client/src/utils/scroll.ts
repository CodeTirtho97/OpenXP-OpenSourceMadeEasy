import { prefersMotion } from './motion'

/** Scrolls the window to the top. `smooth` glides there (instant for reduced motion). */
export function scrollToTop(smooth = false) {
  // jsdom has no real scrolling; skip quietly in tests
  if (typeof navigator !== 'undefined' && navigator.userAgent.includes('jsdom')) return
  // 'instant' (not 'auto') so the page-wide smooth scrolling in index.css doesn't apply to page changes
  window.scrollTo({ top: 0, behavior: smooth && prefersMotion() ? 'smooth' : 'instant' })
}
