import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import HowItWorks from './HowItWorks'
import { levelsFixture } from '../test-fixtures'

afterEach(() => vi.unstubAllGlobals())

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <HowItWorks />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function stubFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/config/levels') return { ok: true, json: async () => levelsFixture }
      return { ok: true, json: async () => ({ points: 40, breakdown: { base: 40, multiplier: 1, belowLevel: false, belowLevelFactor: 1, bonuses: [], capsApplied: [] } }) }
    }),
  )
}

test('renders the levels table from the server config', async () => {
  stubFetch()
  renderPage()
  const row = (await screen.findByRole('rowheader', { name: /Explorer/ })).closest('tr')!
  expect(within(row).getByText('100 XP')).toBeInTheDocument() // reach at
  expect(within(row).getByText('20 XP')).toBeInTheDocument() // easy
  expect(within(row).getByText('70 XP')).toBeInTheDocument() // hard
  expect(screen.getByRole('rowheader', { name: /Rookie/ })).toBeInTheDocument()
  expect(screen.getByRole('rowheader', { name: /Fixer/ })).toBeInTheDocument()
})

test('explains the scoring rules using the configured numbers', async () => {
  stubFetch()
  renderPage()
  await screen.findByText(/How a merged PR is scored/)
  expect(screen.getByText(/\+25 XP/)).toBeInTheDocument()
  expect(screen.getByText(/after 3 PRs in the same repo/)).toBeInTheDocument()
  expect(screen.getByText(/once you pass Level 2/)).toBeInTheDocument()
  expect(screen.getByText(/under 100★ ×0.5/)).toBeInTheDocument()
  expect(screen.getByText(/5,000★ and up ×1.5/)).toBeInTheDocument()
})

test('shows an error when the rules cannot be loaded', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })))
  renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't load the scoring rules/)
})
