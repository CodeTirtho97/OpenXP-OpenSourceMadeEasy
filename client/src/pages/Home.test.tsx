import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import Home from './Home'

afterEach(() => vi.unstubAllGlobals())

function renderHome() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('shows server status once health resolves', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, db: 'up' }) }))
  renderHome()
  expect(await screen.findByText(/database up/)).toBeInTheDocument()
})

test('shows the tagline and a link to the scoring page', () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, db: 'up' }) }))
  renderHome()
  expect(screen.getByText('Open Source. Made Fun.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /how points work/i })).toHaveAttribute('href', '/how-it-works')
})
