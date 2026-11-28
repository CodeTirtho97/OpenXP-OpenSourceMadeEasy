/**
 * True when JS-driven animation should run: the browser hasn't asked for reduced motion, and the player hasn't
 * turned on "Calmer animations" in Settings (false in tests, where matchMedia is missing).
 */
export const prefersMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
  !document.documentElement.classList.contains('calm')

/** The device asks for reduced motion (an accessibility setting): every animation stops. */
export const reducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** "Calmer animations" is on: page motion stops, drawings keep moving at CALM_RATE. */
export const calmMotion = () => typeof document !== 'undefined' && document.documentElement.classList.contains('calm')

/** How fast drawings play with Calmer animations on (CSS loops use the matching --slow: 2.5 in index.css). */
export const CALM_RATE = 0.4
