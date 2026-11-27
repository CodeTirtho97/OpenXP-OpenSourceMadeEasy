import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import IssueCard from './IssueCard'
import { feedIssue, mockApi, renderWithProviders } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

describe('Claim and Save', () => {
  const bodyOf = (api: ReturnType<typeof mockApi>) => JSON.parse(String(api.mock.calls.find(([url]) => url === '/api/claims')![1]!.body))

  test('Claim locks it in and links to the Tracker', async () => {
    const api = mockApi({ 'POST /api/claims': { status: 201, body: { id: 'c1', state: 'COMMENTED' } } })
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: 'Claim' }))
    expect(await screen.findByRole('link', { name: /Claimed ✓ · view in Tracker/ })).toHaveAttribute('href', '/tracker')
    expect(bodyOf(api)).toEqual({ issueId: 'i1', state: 'COMMENTED' })
  })

  test('Save keeps it for later', async () => {
    const api = mockApi({ 'POST /api/claims': { status: 201, body: { id: 'c1', state: 'WATCHING' } } })
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('link', { name: /Saved ✓/ })).toBeInTheDocument()
    expect(bodyOf(api).state).toBe('WATCHING')
  })

  test('explains the Free plan limit on active claims', async () => {
    mockApi({ 'POST /api/claims': { status: 403, body: { code: 'PLAN_LIMIT', feature: 'maxActiveClaims', limit: 5, error: 'full' } } })
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: 'Claim' }))
    expect(await screen.findByText(/doesn't include more issues to work on at once/)).toBeInTheDocument()
  })

  test('cannot claim a locked issue', () => {
    mockApi({})
    renderCard(feedIssue(1, { locked: true, unlocksAt: 700 }))
    expect(screen.getByRole('button', { name: 'Claim' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  test('shows an existing claim from the feed', () => {
    mockApi({})
    renderCard(feedIssue(1, { claimState: 'ASSIGNED' }))
    expect(screen.getByRole('link', { name: /Claimed ✓/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Claim' })).not.toBeInTheDocument()
  })
})

const renderCard = (issue = feedIssue(1)) => renderWithProviders(<IssueCard issue={issue} />)

test('normal: repo, level, difficulty, points, health, community files, competition and reasons', () => {
  mockApi({})
  renderCard(feedIssue(1, { basePoints: 80, multiplier: 1.5, effectivePoints: 120, level: 3, tier: 'MEDIUM' }))
  const card = screen.getByTestId('issue-card')
  expect(within(card).getByRole('link', { name: 'acme/app' })).toHaveAttribute('href', 'https://github.com/acme/app')
  expect(within(card).getByText('L3')).toBeInTheDocument()
  expect(within(card).getByText('Medium')).toBeInTheDocument()
  expect(within(card).getByTestId('points')).toHaveTextContent('80 × 1.5 = 120 XP')
  expect(within(card).getByText(/Health 77/)).toBeInTheDocument()
  expect(within(card).getByText(/65% of PRs merged/)).toBeInTheDocument()
  expect(within(card).getByText('CONTRIBUTING ✓')).toBeInTheDocument()
  expect(within(card).getByText('CoC ✗')).toBeInTheDocument()
  expect(within(card).getByText('nobody asked yet')).toBeInTheDocument()
  expect(within(card).getByText('Java match')).toBeInTheDocument()
  expect(within(card).getByRole('link', { name: /Contributing guide/ })).toHaveAttribute('href', expect.stringContaining('CONTRIBUTING'))
  expect(within(card).queryByRole('alert')).not.toBeInTheDocument()
})

test('below your level: shows the 50% formula', () => {
  mockApi({})
  renderCard(feedIssue(1, { basePoints: 70, multiplier: 1, effectivePoints: 35, belowLevel: true }))
  expect(screen.getByTestId('points')).toHaveTextContent('70 × 1 × ½ = 35 XP')
})

test('locked: greyed out with the XP needed', () => {
  mockApi({})
  renderCard(feedIssue(1, { locked: true, unlocksAt: 700, level: 4 }))
  const card = screen.getByTestId('issue-card')
  expect(card).toHaveAttribute('title', 'Unlocks at 700 XP')
  expect(card.className).toMatch(/opacity-60/)
  expect(screen.getByText('🔒 Unlocks at 700 XP')).toBeInTheDocument()
})

test('stale: unknown repo health and an old check are flagged', () => {
  mockApi({})
  renderCard(feedIssue(1, { lastCheckedAt: new Date(Date.now() - 3 * 86_400_000).toISOString() }, { health: null, aiPolicy: 'MENTIONED' }))
  expect(screen.getByText(/Health checking…/)).toBeInTheDocument()
  expect(screen.getByText(/may be outdated · checked 3 days ago/)).toBeInTheDocument()
  expect(screen.getByText('⚠ read it')).toBeInTheDocument()
})

test('warning: opening the issue re-checks it, and a new assignee or PR shows a warning', async () => {
  const api = mockApi({
    'GET /api/issues/i1/recheck': { body: { id: 'i1', state: 'open', isAssigned: true, linkedPrAttempts: 1, claimComments: 2, lastCheckedAt: new Date().toISOString(), rechecked: true } },
  })
  renderCard()
  fireEvent.click(screen.getByRole('link', { name: 'Open issue' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/Someone was just assigned/)
  expect(screen.getByText('assigned')).toBeInTheDocument()
  expect(screen.getByText('1 open PR')).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith('/api/issues/i1/recheck', expect.anything())
})

test('Check now reports a closed issue', async () => {
  mockApi({ 'GET /api/issues/i1/recheck': { body: { id: 'i1', state: 'closed', isAssigned: false, linkedPrAttempts: 0, claimComments: 0, lastCheckedAt: new Date().toISOString(), rechecked: true } } })
  renderCard()
  fireEvent.click(screen.getByRole('button', { name: 'Check now' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This issue was closed'))
})
