import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, test, vi } from 'vitest'
import PointsCalculator from './PointsCalculator'
import { levelsFixture } from '../test-fixtures'
import type { PreviewRequest, PreviewResponse } from '../types/scoring'

afterEach(() => vi.unstubAllGlobals())

const ok = (points: number, extra: Partial<PreviewResponse['breakdown']> = {}): PreviewResponse => ({
  points,
  breakdown: { base: points, multiplier: 1, belowLevel: false, belowLevelFactor: 1, bonuses: [], capsApplied: [], ...extra },
})

function setup(respond: (body: PreviewRequest) => PreviewResponse | Promise<PreviewResponse>) {
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => ({ ok: true, json: async () => respond(JSON.parse(init.body as string)) }))
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PointsCalculator config={levelsFixture} />
    </QueryClientProvider>,
  )
  const lastBody = () => JSON.parse(fetchMock.mock.calls.at(-1)![1].body as string) as PreviewRequest
  return { fetchMock, lastBody }
}

test('calculates on load and shows the result with its breakdown', async () => {
  const { lastBody } = setup(() => ok(40, { multiplier: 1 }))
  expect(await screen.findByTestId('points')).toHaveTextContent('40')
  expect(lastBody()).toMatchObject({ userLevel: 2, issueLevel: 2, tier: 'MEDIUM', stars: 1000 })
  expect(screen.getByText(/Base points \(L2 Medium\)/)).toBeInTheDocument()
})

test('recalculates when an input changes', async () => {
  const { lastBody } = setup((b) => ok(b.tier === 'HARD' ? 70 : 40))
  expect(await screen.findByTestId('points')).toHaveTextContent('40')
  fireEvent.click(screen.getByRole('button', { name: 'Hard' }))
  await waitFor(() => expect(screen.getByTestId('points')).toHaveTextContent('70'))
  expect(lastBody().tier).toBe('HARD')

  fireEvent.change(screen.getByLabelText('Your level'), { target: { value: '3' } })
  await waitFor(() => expect(lastBody().userLevel).toBe(3))
})

test('sends bonus and repo options', async () => {
  const { lastBody } = setup(() => ok(100))
  await screen.findByTestId('points')
  fireEvent.click(screen.getByLabelText(/first PR to this organisation/i))
  fireEvent.change(screen.getByLabelText(/This is my/), { target: { value: '1' } })
  fireEvent.click(screen.getByRole('button', { name: /Popular/ }))
  await waitFor(() => expect(lastBody()).toMatchObject({ firstInOrg: true, mergedInRepo: 1, stars: 8000 }))
})

test('lists bonuses and the below-level reduction', async () => {
  setup(() => ok(148, { multiplier: 1.5, belowLevel: true, belowLevelFactor: 0.5, bonuses: [{ name: 'First PR in a new organisation', points: 25 }] }))
  expect(await screen.findByText('First PR in a new organisation')).toBeInTheDocument()
  expect(screen.getByText('+ 25')).toBeInTheDocument()
  expect(screen.getByText('Below your level')).toBeInTheDocument()
  expect(screen.getByText('× 0.5')).toBeInTheDocument()
})

test('explains why a PR scored zero', async () => {
  setup(() => ok(0, { capsApplied: ['EASY_PER_REPO_CAP'] }))
  expect(await screen.findByText(/Easy tasks stop earning XP after 3 PRs/)).toBeInTheDocument()
})

test('only asks about earlier easy PRs when the task is Easy', async () => {
  setup(() => ok(20))
  await screen.findByTestId('points')
  expect(screen.queryByLabelText(/Easy PRs already merged/)).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Easy' }))
  expect(await screen.findByLabelText(/Easy PRs already merged/)).toBeInTheDocument()
})

test('shows an error if the server cannot calculate', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })))
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PointsCalculator config={levelsFixture} />
    </QueryClientProvider>,
  )
  expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't calculate/)
})
