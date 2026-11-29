import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { GsocMeterCard, HeatmapCard } from './ProgressWidgets'
import { mockApi, renderWithProviders } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const meter = (count: number, colour: 'green' | 'amber' | 'red', over = {}) => ({ count, threshold: 10, colour, fetchedAt: new Date().toISOString(), stale: false, note: 'GSoC counts people with fewer than ~10 … Check the official FAQ.', ...over })

test.each([
  [3, 'green', 'bg-success'],
  [8, 'amber', 'bg-warn'],
  [12, 'red', 'bg-danger'],
] as const)('GSoC meter %i → %s', async (count, colour, cls) => {
  mockApi({ '/api/gsoc-meter': { body: meter(count, colour) } })
  renderWithProviders(<GsocMeterCard />)
  expect(await screen.findByTestId('gsoc-count')).toHaveTextContent(`${count} / 10`)
  expect(screen.getByTestId('gsoc-bar').className).toContain(cls)
  expect(screen.getByText(/official FAQ/)).toBeInTheDocument()
})

test('a stale meter can be refreshed', async () => {
  const api = mockApi({ '/api/gsoc-meter': { body: meter(4, 'green', { stale: true }) }, '/api/gsoc-meter?refresh=true': { body: meter(5, 'green') } })
  renderWithProviders(<GsocMeterCard />)
  fireEvent.click(await screen.findByRole('button', { name: 'Refresh' }))
  await waitFor(() => expect(screen.getByTestId('gsoc-count')).toHaveTextContent('5 / 10'))
  expect(api.mock.calls.some(([u]) => u === '/api/gsoc-meter?refresh=true')).toBe(true)
})

test('the heatmap shows a year of merges and the streaks', async () => {
  const heatmap = Array.from({ length: 365 }, (_, i) => ({ date: new Date(Date.UTC(2025, 10, 28) + i * 86_400_000).toISOString().slice(0, 10), count: i > 360 ? 1 : 0, points: i > 360 ? 20 : 0 }))
  mockApi({ '/api/progress': { body: { heatmap, dayStreak: 4, weekStreak: 2, mergedThisYear: 4 } } })
  renderWithProviders(<HeatmapCard />)
  const streaks = await screen.findByRole('group', { name: '4 merged, 2-week streak, 4-day streak' })
  expect(streaks).toHaveTextContent('4merged this year')
  expect(streaks).toHaveTextContent('2week streak')
  expect(streaks).toHaveTextContent('4day streak')
  expect(screen.getByRole('img', { name: '4 merged pull requests in the last year' })).toBeInTheDocument()
  // Pointing at a day shows its tooltip: the date, merges and XP; leaving the grid hides it
  const cells = document.querySelectorAll('[data-day]')
  expect(screen.queryByTestId('heatmap-tip')).not.toBeInTheDocument()
  fireEvent.pointerEnter(cells[cells.length - 1])
  expect(screen.getByTestId('heatmap-tip')).toHaveTextContent('1 merged')
  expect(screen.getByTestId('heatmap-tip')).toHaveTextContent('+20 XP')
  fireEvent.pointerEnter(cells[0])
  expect(screen.getByTestId('heatmap-tip')).toHaveTextContent('No merges')
  fireEvent.pointerLeave(screen.getByRole('img', { name: '4 merged pull requests in the last year' }))
  expect(screen.queryByTestId('heatmap-tip')).not.toBeInTheDocument()
})
