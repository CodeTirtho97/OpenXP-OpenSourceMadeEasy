import { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, test, vi } from 'vitest'
import XpEngine from './XpEngine'
import { DEFAULT_FORM } from './shared'
import { levelsFixture } from '../../test-fixtures'
import type { PreviewRequest, PreviewResponse } from '../../types/scoring'

afterEach(() => vi.unstubAllGlobals())

const ok = (points: number, extra: Partial<PreviewResponse['breakdown']> = {}): PreviewResponse => ({
  points,
  breakdown: { base: points, multiplier: 1, belowLevel: false, belowLevelFactor: 1, bonuses: [], capsApplied: [], ...extra },
})

function Harness() {
  const [form, setForm] = useState<PreviewRequest>(DEFAULT_FORM)
  return <XpEngine config={levelsFixture} form={form} onChange={setForm} />
}

function setup(respond: (body: PreviewRequest) => PreviewResponse | Promise<PreviewResponse>) {
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => ({ ok: true, json: async () => respond(JSON.parse(init.body as string)) }))
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Harness />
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

  fireEvent.click(screen.getByRole('button', { name: 'Issue level 3 Fixer' }))
  await waitFor(() => expect(lastBody().issueLevel).toBe(3))
  expect(screen.getByRole('button', { name: 'Issue level 3 Fixer' })).toHaveAttribute('aria-pressed', 'true')
})

test('sends bonus and repo options', async () => {
  const { lastBody } = setup(() => ok(100))
  await screen.findByTestId('points')
  fireEvent.click(screen.getByLabelText(/first PR to this organisation/i))
  fireEvent.change(screen.getByLabelText(/This is my/), { target: { value: '1' } })
  fireEvent.click(screen.getByRole('button', { name: /Popular/ }))
  await waitFor(() => expect(lastBody()).toMatchObject({ firstInOrg: true, mergedInRepo: 1, stars: 8000 }))
})

test('the star slider uses a log scale and lights the matching band', async () => {
  const { lastBody } = setup(() => ok(40))
  await screen.findByTestId('points')
  fireEvent.change(screen.getByLabelText('Repo stars slider'), { target: { value: '80' } }) // 10^4 - 1 ≈ 10,000★
  await waitFor(() => expect(lastBody().stars).toBe(10000))
  expect(screen.getByLabelText('Repo stars')).toHaveValue(10000)
})

test('shows each stage running value and lists bonuses and the below-level reduction', async () => {
  setup(() => ok(148, { base: 70, multiplier: 1.5, belowLevel: true, belowLevelFactor: 0.5, bonuses: [{ name: 'First PR in a new organisation', points: 25 }] }))
  const receipt = await screen.findByTestId('receipt')
  expect(within(receipt).getByText('First PR in a new organisation')).toBeInTheDocument()
  expect(within(receipt).getByText('+ 25')).toBeInTheDocument()
  expect(within(receipt).getByText('Below your level')).toBeInTheDocument()
  expect(within(receipt).getByText('× 0.5')).toBeInTheDocument()
  // Stage operations: base 70 → ×1.5 → ×0.5 → +25
  expect(screen.getByText('×1.5')).toBeInTheDocument()
  expect(screen.getByText('×0.5')).toBeInTheDocument()
  expect(screen.getByText('+25')).toBeInTheDocument()
})

test('explains why a PR scored zero', async () => {
  setup(() => ok(0, { capsApplied: ['EASY_PER_REPO_CAP'] }))
  expect(await screen.findByText(/Easy tasks stop earning XP after 3 PRs/)).toBeInTheDocument()
  expect(screen.getByText('= 0')).toBeInTheDocument()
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
      <Harness />
    </QueryClientProvider>,
  )
  expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't calculate/)
})
