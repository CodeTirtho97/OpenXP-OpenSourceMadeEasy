import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Tracker from './Tracker'
import { mockApi as baseMockApi, planFixture, renderWithProviders } from '../test-utils'
import type { Claim, ClaimsList } from '../types/claims'

// The Tracker also shows the PR section, which loads PRs and the plan
const mockApi = (routes: Parameters<typeof baseMockApi>[0]) => baseMockApi({ '/api/prs': { body: { lastSyncAt: null, prs: [] } }, '/api/plan': { body: planFixture }, ...routes })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const claim = (id: string, over: Partial<Claim> = {}): Claim => ({
  id,
  issueId: `i-${id}`,
  state: 'COMMENTED',
  locked: { level: 2, tier: 'EASY', basePoints: 20, userLevel: 2 },
  issue: { title: `Task ${id}`, url: `https://github.com/acme/app/issues/${id}`, repoFullName: 'acme/app', number: 1 },
  expectedPoints: 30,
  multiplier: 1.5,
  live: { state: 'open', isAssigned: false, linkedPrAttempts: 0, claimComments: 0, lastCheckedAt: null, health: 80 },
  history: [{ state: 'COMMENTED', at: new Date().toISOString() }],
  pr: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...over,
})
const list = (claims: Claim[], over: Partial<ClaimsList> = {}): ClaimsList => ({ claims, active: 1, limit: 5, ...over })
const liveWith = (over: Partial<NonNullable<Claim['live']>>): Claim['live'] => ({ state: 'open', isAssigned: false, linkedPrAttempts: 0, claimComments: 0, lastCheckedAt: null, health: 80, ...over })

test('shows each claim in its column with the locked level, tier and XP', async () => {
  mockApi({ '/api/claims': { body: list([claim('a'), claim('b', { state: 'WATCHING' }), claim('c', { state: 'PR_OPEN' })]) } })
  renderWithProviders(<Tracker />)
  const commented = (await screen.findByRole('heading', { name: /^Commented/ })).closest('section')!
  expect(within(commented).getByRole('link', { name: '#1 Task a' })).toBeInTheDocument()
  expect(within(commented).getByText('30 XP')).toBeInTheDocument()
  expect(within(screen.getByRole('heading', { name: /^Watching/ }).closest('section')!).getByText('#1 Task b')).toBeInTheDocument()
  const prOpen = screen.getByRole('heading', { name: /^PR open/ }).closest('section')!
  expect(within(prOpen).getByText('Follows your PR automatically')).toBeInTheDocument()
  expect(screen.getByTestId('active')).toHaveTextContent('Working on 1 of 5')
})

test('moves a claim by hand', async () => {
  const api = mockApi({ '/api/claims': { body: list([claim('a')]) }, 'PATCH /api/claims/a': { body: { id: 'a', state: 'ASSIGNED' } } })
  renderWithProviders(<Tracker />)
  fireEvent.change(await screen.findByLabelText('Move Task a to'), { target: { value: 'ASSIGNED' } })
  await waitFor(() => {
    const call = api.mock.calls.find(([url, init]) => url === '/api/claims/a' && init?.method === 'PATCH')
    expect(JSON.parse(String(call![1]!.body))).toEqual({ state: 'ASSIGNED' })
  })
})

test('removes a claim after confirming', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const api = mockApi({ '/api/claims': { body: list([claim('a')]) }, 'DELETE /api/claims/a': { body: { ok: true } } })
  renderWithProviders(<Tracker />)
  fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
  await waitFor(() => expect(api.mock.calls.some(([url, init]) => url === '/api/claims/a' && init?.method === 'DELETE')).toBe(true))
})

test('does not remove without confirmation', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(false)
  const api = mockApi({ '/api/claims': { body: list([claim('a')]) } })
  renderWithProviders(<Tracker />)
  fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
  expect(api.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false)
})

test('warns when someone else opened a PR or the issue was closed', async () => {
  mockApi({
    '/api/claims': {
      body: list([claim('a', { live: liveWith({ linkedPrAttempts: 1 }) }), claim('b', { live: liveWith({ state: 'closed' }) }), claim('c', { live: null })]),
    },
  })
  renderWithProviders(<Tracker />)
  expect(await screen.findByText('Someone else has an open PR for this issue.')).toBeInTheDocument()
  expect(screen.getByText('The issue was closed.')).toBeInTheDocument()
  expect(screen.getByText(/No longer in search results/)).toBeInTheDocument()
})

test('explains the active-claim limit when moving into an active state', async () => {
  mockApi({ '/api/claims': { body: list([claim('a', { state: 'WATCHING' })]) }, 'PATCH /api/claims/a': { status: 403, body: { code: 'PLAN_LIMIT', feature: 'maxActiveClaims', limit: 5 } } })
  renderWithProviders(<Tracker />)
  fireEvent.change(await screen.findByLabelText('Move Task a to'), { target: { value: 'COMMENTED' } })
  expect(await screen.findByText(/doesn't include more issues to work on at once/)).toBeInTheDocument()
})

test('points to Explore when empty', async () => {
  mockApi({ '/api/claims': { body: list([], { active: 0 }) } })
  renderWithProviders(<Tracker />)
  expect(await screen.findByText(/Nothing tracked yet/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Explore issues' })).toHaveAttribute('href', '/explore')
})
