import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Watchlist from './Watchlist'
import { feedIssue, feedResponse, mockApi, planFixture, renderWithProviders } from '../../test-utils'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const KEY = 'watch|u1'
const done = { searchKey: KEY, status: 'DONE', fetchedAt: new Date().toISOString(), error: null, hasResults: true, free: true }
const routes = (repos: string[], over: Record<string, unknown> = {}) => ({
  '/api/watch': { body: { repos, limit: 3, searchKey: KEY } },
  '/api/search/*': { body: done },
  '/api/feed*': { body: feedResponse([]) },
  '/api/issues*': { body: feedResponse([feedIssue(1, { title: 'Fix the exporter' })]) },
  '/api/claims': { body: { claims: [], active: 0, limit: 5 } },
  '/api/plan': { body: planFixture },
  ...over,
})

test('an empty list explains how to start, and shows how many repos the plan allows', async () => {
  mockApi(routes([]))
  renderWithProviders(<Watchlist />)
  expect(await screen.findByText(/aren't watching any repos yet/)).toBeInTheDocument()
  expect(screen.getByText('0 of 3 watched')).toBeInTheDocument()
})

test('watched repos and their issues are listed, asking for every health level', async () => {
  const api = mockApi(routes(['acme/app']))
  renderWithProviders(<Watchlist />)
  expect(await screen.findByText('acme/app')).toBeInTheDocument()
  expect(await screen.findByText('#1 Fix the exporter')).toBeInTheDocument()
  const feedCall = api.mock.calls.map((c) => String(c[0])).find((u) => u.startsWith('/api/issues'))!
  expect(feedCall).toContain('minHealth=0') // a repo you chose is never hidden for its health
  expect(feedCall).toContain(`searchKey=${encodeURIComponent(KEY)}`)
})

test('adding a repo posts what was typed', async () => {
  const api = mockApi(routes([], { 'POST /api/watch': { body: { repos: ['acme/app'], limit: 3, searchKey: KEY } } }))
  renderWithProviders(<Watchlist />)
  fireEvent.change(await screen.findByLabelText('Repo to watch'), { target: { value: 'https://github.com/acme/app' } })
  fireEvent.click(screen.getByRole('button', { name: /Watch/ }))
  await waitFor(() => expect(api).toHaveBeenCalledWith('/api/watch', expect.objectContaining({ method: 'POST', body: JSON.stringify({ repo: 'https://github.com/acme/app' }) })))
})

test('at the plan limit the input is locked', async () => {
  mockApi(routes(['a/a', 'b/b', 'c/c']))
  renderWithProviders(<Watchlist />)
  await waitFor(() => expect(screen.getByLabelText('Repo to watch')).toBeDisabled())
  expect(screen.getByText('3 of 3 watched')).toBeInTheDocument()
})

test('removing a repo deletes it', async () => {
  const api = mockApi(routes(['acme/app'], { 'DELETE /api/watch/acme/app': { body: { repos: [], limit: 3, searchKey: KEY } } }))
  renderWithProviders(<Watchlist />)
  fireEvent.click(await screen.findByRole('button', { name: 'Stop watching acme/app' }))
  await waitFor(() => expect(api).toHaveBeenCalledWith('/api/watch/acme/app', expect.objectContaining({ method: 'DELETE' })))
})
