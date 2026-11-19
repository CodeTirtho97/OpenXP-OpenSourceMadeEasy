import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, test, vi } from 'vitest'
import Home from './Home'

afterEach(() => vi.unstubAllGlobals())

test('shows server status once health resolves', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, db: 'up' }) }))
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Home />
    </QueryClientProvider>,
  )
  expect(await screen.findByText(/database up/)).toBeInTheDocument()
})
