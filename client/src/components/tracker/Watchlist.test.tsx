import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Watchlist from './Watchlist'
import { mockApi, planFixture, renderWithProviders } from '../../test-utils'
import type { WatchedPr } from '../../api/watch'
import type { Claim } from '../../types/claims'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const pr = (n: number, over: Partial<WatchedPr> = {}): WatchedPr => ({
  id: `w${n}`,
  repoFullName: 'acme/app',
  number: n,
  url: `https://github.com/acme/app/pull/${n}`,
  title: `PR number ${n}`,
  state: 'OPEN',
  tracked: false,
  author: 'carol',
  comments: 0,
  changedFiles: 3,
  mergedAt: null,
  prUpdatedAt: new Date().toISOString(),
  checkedAt: new Date().toISOString(),
  unavailable: false,
  addedAt: new Date().toISOString(),
  ...over,
})
const saved = (id: string): Claim =>
  ({
    id,
    issueId: `i-${id}`,
    state: 'WATCHING',
    locked: { level: 2, tier: 'EASY', basePoints: 20, userLevel: 2 },
    issue: { title: `Saved issue ${id}`, url: `https://github.com/acme/app/issues/${id}`, repoFullName: 'acme/app', number: 1 },
    expectedPoints: 30,
    multiplier: 1.5,
    live: { state: 'open', isAssigned: false, linkedPrAttempts: 0, claimComments: 0, lastCheckedAt: null, health: 80 },
    history: [],
    pr: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }) as unknown as Claim

const setup = (prs: WatchedPr[], claims: Claim[] = [], extra = {}) =>
  mockApi({
    '/api/watch': { body: { prs, limit: 5 } },
    'POST /api/watch/refresh': { body: { prs, limit: 5, checked: 0 } },
    '/api/claims': { body: { claims, active: 0, limit: 5 } },
    '/api/plan': { body: planFixture },
    ...extra,
  })

test('lists watched pull requests with their state, and saved issues from Explore', async () => {
  setup([pr(1), pr(2, { state: 'MERGED' }), pr(3, { state: 'DRAFT' }), pr(4, { state: 'CLOSED' })], [saved('a')])
  renderWithProviders(<Watchlist />)
  expect(await screen.findByText('PR number 1')).toBeInTheDocument()
  expect(screen.getAllByTestId('watched-pr')).toHaveLength(4)
  for (const label of ['Open', 'Merged', 'Draft', 'Closed']) expect(screen.getByText(label)).toBeInTheDocument()
  expect(screen.getByText('4 of 5 watched')).toBeInTheDocument()
  expect(await screen.findByText('Saved issue a')).toBeInTheDocument()
})

test('says how to start when both lists are empty', async () => {
  setup([])
  renderWithProviders(<Watchlist />)
  expect(await screen.findByText(/No pull requests yet/)).toBeInTheDocument()
  expect(await screen.findByText('No saved issues yet.')).toBeInTheDocument()
})

test('opening the tab re-checks the pull requests on GitHub', async () => {
  const api = setup([pr(1)])
  renderWithProviders(<Watchlist />)
  await screen.findByText('PR number 1')
  await waitFor(() => expect(api).toHaveBeenCalledWith('/api/watch/refresh', expect.objectContaining({ method: 'POST', body: JSON.stringify({ force: false }) })))
})

test('pasting a link posts it as typed and clears the box', async () => {
  const api = setup([], [], { 'POST /api/watch': { body: { prs: [pr(7)], limit: 5 } } })
  renderWithProviders(<Watchlist />)
  const box = await screen.findByLabelText('Pull request link')
  fireEvent.change(box, { target: { value: 'https://github.com/acme/app/pull/7' } })
  fireEvent.click(screen.getByRole('button', { name: /Watch/ }))
  await waitFor(() => expect(api).toHaveBeenCalledWith('/api/watch', expect.objectContaining({ method: 'POST', body: JSON.stringify({ link: 'https://github.com/acme/app/pull/7' }) })))
  expect(await screen.findByText('PR number 7')).toBeInTheDocument()
  expect(box).toHaveValue('')
})

test('shows the server\'s message for a link that is not a pull request', async () => {
  setup([], [], { 'POST /api/watch': { status: 400, body: { code: 'INVALID_INPUT', error: 'Paste a pull request link, like github.com/owner/repo/pull/123.' } } })
  renderWithProviders(<Watchlist />)
  fireEvent.change(await screen.findByLabelText('Pull request link'), { target: { value: 'https://github.com/acme/app' } })
  fireEvent.click(screen.getByRole('button', { name: /Watch/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Paste a pull request link')
})

test('at the plan limit the box is locked; a server limit error shows the upgrade note', async () => {
  setup([pr(1), pr(2), pr(3), pr(4), pr(5)])
  renderWithProviders(<Watchlist />)
  await waitFor(() => expect(screen.getByLabelText('Pull request link')).toBeDisabled())
  expect(screen.getByText('5 of 5 watched')).toBeInTheDocument()
})

test('a limit error from the server shows the upgrade note', async () => {
  setup([pr(1)], [], { 'POST /api/watch': { status: 403, body: { code: 'PLAN_LIMIT', feature: 'maxWatchedPrs', limit: 5, requiredPlan: 'pro', error: 'limit' } } })
  renderWithProviders(<Watchlist />)
  fireEvent.change(await screen.findByLabelText('Pull request link'), { target: { value: 'acme/app#9' } })
  fireEvent.click(screen.getByRole('button', { name: /Watch/ }))
  expect(await screen.findByText(/watched pull requests/)).toBeInTheDocument()
})

test('a pull request GitHub no longer finds is marked, and can be removed', async () => {
  const api = setup([pr(1, { unavailable: true })], [], { 'DELETE /api/watch/w1': { body: { prs: [], limit: 5 } } })
  renderWithProviders(<Watchlist />)
  expect(await screen.findByText('Not found')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Stop watching acme/app#1' }))
  await waitFor(() => expect(api).toHaveBeenCalledWith('/api/watch/w1', expect.objectContaining({ method: 'DELETE' })))
})

test('a saved issue can start racing, or be removed', async () => {
  const api = setup([], [saved('a')], { 'PATCH /api/claims/a': { body: { id: 'a', state: 'COMMENTED' } }, 'DELETE /api/claims/a': { body: { ok: true } } })
  renderWithProviders(<Watchlist />)
  fireEvent.click(await screen.findByRole('button', { name: 'Start racing' }))
  await waitFor(() => expect(api).toHaveBeenCalledWith('/api/claims/a', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ state: 'COMMENTED' }) })))
  fireEvent.click(screen.getByRole('button', { name: 'Remove Saved issue a from saved' }))
  await waitFor(() => expect(api).toHaveBeenCalledWith('/api/claims/a', expect.objectContaining({ method: 'DELETE' })))
})

test('marks a pull request the Tracker already follows as already tracked', async () => {
  setup([pr(1, { tracked: true, state: 'MERGED' }), pr(2)])
  renderWithProviders(<Watchlist />)
  await screen.findByText('PR number 1')
  expect(screen.getAllByText('Already tracked')).toHaveLength(1)
})
