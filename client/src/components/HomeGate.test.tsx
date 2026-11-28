import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import HomeGate from './HomeGate'

afterEach(() => vi.unstubAllGlobals())

function renderAt(meResponse: { ok: boolean; status: number; body: unknown }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url === '/api/me'
        ? { ok: meResponse.ok, status: meResponse.status, json: async () => meResponse.body }
        : { ok: true, status: 200, json: async () => ({}) },
    ),
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<HomeGate />} />
          <Route path="/dashboard" element={<p>dashboard page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('a signed-in player opening / lands on the Dashboard', async () => {
  renderAt({ ok: true, status: 200, body: { githubId: 1, login: 'me' } })
  expect(await screen.findByText('dashboard page')).toBeInTheDocument()
})

test('when the server is unreachable, / shows the outage screen instead of a blank page', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }),
  )
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<HomeGate />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(await screen.findByRole('heading', { name: "Can't reach OpenXP" })).toBeInTheDocument()
})

test('a signed-out visitor sees the landing page', async () => {
  renderAt({ ok: false, status: 401, body: { error: 'Not signed in' } })
  expect(await screen.findByRole('heading', { level: 1, name: /Level up in open-source/ })).toBeInTheDocument()
})
