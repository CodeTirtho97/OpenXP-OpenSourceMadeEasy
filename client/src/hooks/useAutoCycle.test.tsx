import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useAutoCycle } from './useAutoCycle'

let observerCallback: IntersectionObserverCallback = () => undefined

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb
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

function Demo() {
  const c = useAutoCycle<HTMLDivElement>(3, 1000)
  return (
    <div {...c.bind} data-testid="area">
      <p data-testid="index">{c.index}</p>
      <button type="button" onClick={() => c.select(2)}>
        third
      </button>
    </div>
  )
}

const visible = () => act(() => observerCallback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver))
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms))

test('advances only while on screen, and wraps around', () => {
  render(<Demo />)
  tick(3000)
  expect(screen.getByTestId('index')).toHaveTextContent('0')
  visible()
  tick(1000)
  expect(screen.getByTestId('index')).toHaveTextContent('1')
  tick(1000)
  tick(1000)
  expect(screen.getByTestId('index')).toHaveTextContent('0')
})

test('pauses while the pointer is inside and resumes from the chosen item on leave', () => {
  render(<Demo />)
  visible()
  fireEvent.pointerEnter(screen.getByTestId('area'))
  fireEvent.click(screen.getByRole('button', { name: 'third' }))
  tick(5000)
  expect(screen.getByTestId('index')).toHaveTextContent('2')
  fireEvent.pointerLeave(screen.getByTestId('area'))
  tick(1000)
  expect(screen.getByTestId('index')).toHaveTextContent('0')
})
