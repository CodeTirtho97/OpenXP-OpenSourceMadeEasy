import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import LoopRing from './LoopRing'
import ShortVersion from './ShortVersion'

let observers: IntersectionObserverCallback[] = []

beforeEach(() => {
  vi.useFakeTimers()
  observers = []
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IntersectionObserverCallback) {
        observers.push(cb)
      }
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const onScreen = () => act(() => observers.forEach((cb) => cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)))
/** Advance one timed step at a time (each step schedules the next after React re-renders). */
const steps = (n: number, ms: number) => {
  for (let i = 0; i < n; i++) act(() => vi.advanceTimersByTime(ms))
}

// Ring timing: start pause, then per stop: travel (1000) → arrive → dwell (900, or 1800 at Merged)
const TRAVEL = 1000
const DWELL = 900
const MERGE_DWELL = 1800
const BANK = 900 // XP lands in the centre this long after arriving at "Merged"
const END = 3600
const C = 2 * Math.PI * 44 // the outer ring's circumference
/** Travel to a stop and arrive. */
const reach = () => steps(1, TRAVEL)
const xp = () => screen.getByTestId('loop-xp').textContent
/** How much of the ring the arc covers (0–1). */
const arc = () => 1 - Number(screen.getByTestId('loop-arc').getAttribute('stroke-dashoffset')) / C

test('the arc covers exactly Pick → current stop: step 1 is never skipped', () => {
  render(<LoopRing />)
  onScreen()
  steps(1, 800)
  reach() // at "Pick an issue"
  expect(arc()).toBeCloseTo(0)
  steps(1, DWELL)
  reach() // at "Open a PR"
  expect(arc()).toBeCloseTo(0.25)
  steps(1, DWELL)
  reach() // at "Merged"
  expect(arc()).toBeCloseTo(0.5)
})

test('only "Merged" pays: grey "0 XP" at the other stops, and the XP lands when the orbs arrive', () => {
  render(<LoopRing />)
  onScreen()
  steps(1, 800)
  reach() // Pick an issue
  expect(screen.getByText('0 XP', { selector: '.animate-rise-in' })).toBeInTheDocument()
  steps(1, DWELL)
  reach() // Open a PR
  expect(xp()).toBe('0')
  steps(1, DWELL) // travelling to "Merged"…
  expect(screen.queryByText('+20 XP')).not.toBeInTheDocument() // …not there yet
  reach() // arrived: "+20 XP" pops, orbs fly…
  expect(screen.getByText('+20 XP')).toBeInTheDocument()
  expect(xp()).toBe('0') // …the total hasn't changed yet
  steps(1, BANK) // the orbs land
  expect(xp()).toBe('20')
})

test('three laps reach Level 2; then the arc closes the circle and the story restarts at step 1', () => {
  render(<LoopRing />)
  onScreen()
  steps(1, 800)
  for (let s = 1; s <= 12; s++) {
    reach()
    if (s === 12) break
    steps(1, s % 4 === 3 ? MERGE_DWELL : DWELL)
  }
  expect(screen.getByText('Level up!')).toBeInTheDocument()
  expect(screen.getByText('L2 Explorer')).toBeInTheDocument()
  expect(arc()).toBeCloseTo(0.75)
  steps(1, END) // travelling the last quarter back to "Pick an issue"
  expect(arc()).toBeCloseTo(1)
  reach() // closed: back to step 1, XP reset
  steps(1, 0)
  expect(arc()).toBeCloseTo(0)
  expect(xp()).toBe('0')
})

test('no maths needed: the cursor clicks Claim, then the XP locks in', () => {
  render(<ShortVersion />)
  onScreen()
  expect(screen.getByText('Claim')).toBeInTheDocument()
  expect(screen.queryByText('40 XP locked in')).not.toBeInTheDocument()
  steps(2, 1000) // cursor arrives, then clicks
  expect(screen.getByText('Claimed')).toBeInTheDocument()
  steps(1, 1000) // the lock snaps shut
  expect(screen.getByText('40 XP locked in')).toBeInTheDocument()
  steps(1, 1000) // hold…
  steps(1, 2600) // …then it starts over
  expect(screen.getByText('Claim')).toBeInTheDocument()
})
