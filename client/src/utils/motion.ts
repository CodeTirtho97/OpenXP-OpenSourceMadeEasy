/** True when JS-driven animation should run: a browser that hasn't asked for reduced motion (false in tests, where matchMedia is missing). */
export const prefersMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
