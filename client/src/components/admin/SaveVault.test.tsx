import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import SaveVault from './SaveVault'
import { mockApi, renderWithProviders } from '../../test-utils'
import type { StorageOverview } from '../../types/admin'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const storage = (over: Partial<StorageOverview> = {}): StorageOverview => ({
  usedMb: 12.5,
  freeTierMb: 512,
  pct: 2,
  searches: 3,
  repos: 10,
  issues: 40,
  trackedIssues: 2,
  incidents: 1,
  runningSearches: 0,
  ...over,
})

const slot = async (name: string) => (await screen.findByText(name)).closest('li')!

test('shows how full the vault is and what each slot holds', async () => {
  mockApi({ '/api/admin/storage': { body: storage() } })
  renderWithProviders(<SaveVault />)
  expect(await screen.findByRole('meter', { name: /12\.50 MB of 512 MB used, 2%/ })).toBeInTheDocument()
  expect(within(await slot('Search cache')).getByText('3 cached searches')).toBeInTheDocument()
  expect(within(await slot('Repos and issues')).getByText('10 repos | 40 issues | 2 tracked')).toBeInTheDocument()
  expect(within(await slot('Incident log')).getByText('1 entry')).toBeInTheDocument()
})

test('clearing takes two clicks, then shows what was removed and the new counts', async () => {
  const api = mockApi({
    '/api/admin/storage': { body: storage() },
    'POST /api/admin/storage/clear': (body) => ({
      body: { target: (body as { target: string }).target, removed: { searches: 3, issues: 38, repos: 9 }, storage: storage({ searches: 0, repos: 1, issues: 2 }) },
    }),
  })
  renderWithProviders(<SaveVault />)
  const row = await slot('Repos and issues')
  fireEvent.click(within(row).getByRole('button', { name: 'Clear' }))
  expect(api).not.toHaveBeenCalledWith('/api/admin/storage/clear', expect.anything()) // armed only
  fireEvent.click(within(row).getByRole('button', { name: 'Yes, clear repos and issues' }))

  expect(await within(row).findByText('Cleared 3 searches | 38 issues | 9 repos')).toBeInTheDocument()
  expect(within(row).getByText('1 repo | 2 issues | 2 tracked')).toBeInTheDocument()
  const call = api.mock.calls.find(([url]) => url === '/api/admin/storage/clear')!
  expect(JSON.parse(String(call[1]!.body))).toEqual({ target: 'catalog' })
})

test('cancel, or waiting, disarms a clear without deleting anything', async () => {
  const api = mockApi({ '/api/admin/storage': { body: storage() } })
  renderWithProviders(<SaveVault />)
  const row = await slot('Incident log')
  fireEvent.click(within(row).getByRole('button', { name: 'Clear' }))
  fireEvent.click(within(row).getByRole('button', { name: 'Cancel' }))
  expect(within(row).getByRole('button', { name: 'Clear' })).toBeInTheDocument()

  vi.useFakeTimers()
  fireEvent.click(within(row).getByRole('button', { name: 'Clear' }))
  expect(within(row).getByRole('button', { name: 'Yes, clear incident log' })).toBeInTheDocument()
  await act(async () => vi.advanceTimersByTime(8000))
  expect(within(row).getByRole('button', { name: 'Clear' })).toBeInTheDocument()
  expect(api.mock.calls.some(([url]) => url === '/api/admin/storage/clear')).toBe(false)
})

test('while a search is fetching, searches and repos wait; the incident log can still be cleared', async () => {
  mockApi({ '/api/admin/storage': { body: storage({ runningSearches: 1 }) } })
  renderWithProviders(<SaveVault />)
  for (const name of ['Search cache', 'Repos and issues']) {
    const row = await slot(name)
    expect(within(row).getByRole('button', { name: 'Clear' })).toBeDisabled()
    expect(within(row).getByText(/A search is fetching from GitHub right now/)).toBeInTheDocument()
  }
  expect(within(await slot('Incident log')).getByRole('button', { name: 'Clear' })).toBeEnabled()
})

test("an empty slot can't be cleared, and a server refusal is shown", async () => {
  mockApi({
    '/api/admin/storage': { body: storage({ incidents: 0 }) },
    'POST /api/admin/storage/clear': { status: 409, body: { code: 'JOBS_RUNNING', error: 'A search is still fetching from GitHub. Try again when it has finished.' } },
  })
  renderWithProviders(<SaveVault />)
  expect(within(await slot('Incident log')).getByRole('button', { name: 'Empty' })).toBeDisabled()
  const row = await slot('Search cache')
  fireEvent.click(within(row).getByRole('button', { name: 'Clear' }))
  fireEvent.click(within(row).getByRole('button', { name: 'Yes, clear search cache' }))
  await waitFor(() => expect(within(row).getByRole('alert')).toHaveTextContent('A search is still fetching from GitHub'))
})
