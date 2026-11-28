import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import LevelPath from './LevelPath'
import { levelsFixture } from '../../test-fixtures'

let observe: IntersectionObserverCallback = () => undefined

beforeEach(() => {
  vi.useFakeTimers()
  // Motion allowed, and the section on screen
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IntersectionObserverCallback) {
        observe = cb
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

const card = () => screen.getByRole('article')
const heading = () => within(card()).getByRole('heading', { level: 3 }).textContent
const onScreen = () => act(() => observe([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver))
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

test('autoplay: three "+XP" badges pop one by one, then the bar arrives and the card changes', () => {
  render(<LevelPath config={levelsFixture.levels} />)
  expect(heading()).toBe('Rookie')
  onScreen()
  expect(screen.getByText('autoplaying')).toBeInTheDocument()
  wait(1600)
  expect(screen.getByText('+20 XP')).toBeInTheDocument() // Rookie's Medium
  expect(screen.queryByText('+40 XP')).not.toBeInTheDocument()
  wait(1300)
  expect(screen.getByText('+40 XP')).toBeInTheDocument() // Rookie's Hard
  wait(1300)
  expect(screen.getByText('+10 XP')).toBeInTheDocument() // Rookie's Easy
  expect(heading()).toBe('Rookie') // the bar hasn't arrived yet
  wait(1200)
  expect(heading()).toBe('Explorer')
})

test('clicking a level moves the bar there first, then shows its card; autoplay stops', () => {
  render(<LevelPath config={levelsFixture.levels} />)
  onScreen()
  fireEvent.click(screen.getByRole('button', { name: 'Fixer, level 3' }))
  expect(screen.getByRole('button', { name: 'Fixer, level 3' })).toHaveAttribute('aria-pressed', 'true')
  expect(heading()).toBe('Rookie') // still travelling
  wait(1200)
  expect(heading()).toBe('Fixer')
  fireEvent.click(screen.getByRole('button', { name: 'Explorer, level 2' }))
  wait(1200)
  expect(heading()).toBe('Explorer')
  wait(20000)
  expect(heading()).toBe('Explorer') // no autoplay after a click
  fireEvent.click(screen.getByRole('button', { name: /replay/ }))
  expect(heading()).toBe('Rookie')
  expect(screen.getByText('autoplaying')).toBeInTheDocument()
})

test('each marker shows the XP needed; the card has a quip, rewards with an example and why, and the next level', () => {
  // Reduced motion: no travelling or counting, so the card's content is final at once
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} }))
  render(<LevelPath config={levelsFixture.levels} />)
  for (const xp of ['0 XP', '100 XP', '300 XP']) expect(screen.getAllByText(xp).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: 'Explorer, level 2' }))
  const c = card()
  expect(within(c).getByText('Level 2')).toBeInTheDocument()
  expect(within(c).getByText(/Good thing you packed a compass/)).toBeInTheDocument()
  const rewards = within(c).getByRole('list', { name: 'Explorer rewards' })
  for (const xp of ['20 XP', '40 XP', '70 XP']) expect(within(rewards).getByText(xp)).toBeInTheDocument()
  expect(within(rewards).getByText('Add a unit test')).toBeInTheDocument()
  // "Why" lines are written for this level, not shared
  expect(within(rewards).getByText(/You write new test code without touching the logic/)).toBeInTheDocument()
  expect(within(c).getByText(/plus a preview of Level 3 Easy issues/)).toBeInTheDocument()
  expect(within(c).getByText('Road to Fixer')).toBeInTheDocument()
  expect(within(c).getByText(/About 5 Medium merges/)).toBeInTheDocument() // (300 - 100) / 40
  expect(within(c).queryByRole('button')).not.toBeInTheDocument() // no Next button

  fireEvent.click(screen.getByRole('button', { name: 'Rookie, level 1' }))
  expect(within(card()).getByText(/You just learn the flow/)).toBeInTheDocument() // Rookie's Easy is not Explorer's Easy
  fireEvent.click(screen.getByRole('button', { name: 'Fixer, level 3' }))
  expect(within(card()).getByText('The summit')).toBeInTheDocument() // last level in the fixture
})

test('the stat tiles: ladder, Easy payout growth and the top prize', () => {
  render(<LevelPath config={levelsFixture.levels} />)
  expect(screen.getByText('Climb the ladder')).toBeInTheDocument()
  expect(screen.getByText(/Rookie at the bottom, Fixer at the top/)).toBeInTheDocument()
  expect(screen.getByText(/An Easy task pays 5× more at Fixer than for a Rookie/)).toBeInTheDocument() // 50 / 10
  expect(screen.getByText('120 XP')).toBeInTheDocument() // Fixer's Hard
  expect(screen.getByText(/Worth 12 of a Rookie’s easiest tasks/)).toBeInTheDocument() // 120 / 10
})

test('pointing at the path pauses autoplay', () => {
  render(<LevelPath config={levelsFixture.levels} />)
  onScreen()
  fireEvent.pointerEnter(screen.getByRole('button', { name: 'Rookie, level 1' }))
  expect(screen.getByText('paused')).toBeInTheDocument()
  wait(12000)
  expect(heading()).toBe('Rookie')
})
