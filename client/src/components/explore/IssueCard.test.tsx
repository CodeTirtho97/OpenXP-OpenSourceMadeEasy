import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import IssueCard from './IssueCard'
import { feedIssue, mockApi, renderWithProviders } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

describe('Claim and Save', () => {
  const bodyOf = (api: ReturnType<typeof mockApi>) => JSON.parse(String(api.mock.calls.find(([url]) => url === '/api/claims')![1]!.body))

  test('Claim locks it in and links to the Tracker', async () => {
    const api = mockApi({ 'POST /api/claims': { status: 201, body: { id: 'c1', state: 'COMMENTED' } } })
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: 'Claim' }))
    expect(await screen.findByRole('link', { name: /Claimed \| view in Tracker/ })).toHaveAttribute('href', '/tracker')
    expect(bodyOf(api)).toEqual({ issueId: 'i1', state: 'COMMENTED' })
  })

  test('a claim can be undone right on the card', async () => {
    const api = mockApi({ 'POST /api/claims': { status: 201, body: { id: 'c1', state: 'COMMENTED' } }, 'DELETE /api/claims/c1': { body: { ok: true } } })
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: 'Claim' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo claim' }))
    expect(await screen.findByRole('button', { name: 'Claim' })).toBeEnabled()
    expect(screen.queryByRole('link', { name: /view in Tracker/ })).not.toBeInTheDocument()
    expect(api.mock.calls.some(([url, init]) => url === '/api/claims/c1' && init?.method === 'DELETE')).toBe(true)
  })

  test('an existing claim from the feed can be undone too', async () => {
    mockApi({ 'DELETE /api/claims/c9': { body: { ok: true } } })
    renderCard(feedIssue(1, { claimState: 'WATCHING', claimId: 'c9' }))
    fireEvent.click(screen.getByRole('button', { name: 'Undo save' }))
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  test('Save keeps it for later', async () => {
    const api = mockApi({ 'POST /api/claims': { status: 201, body: { id: 'c1', state: 'WATCHING' } } })
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('link', { name: /Saved \| view in Watchlist/ })).toHaveAttribute('href', '/tracker?tab=watchlist')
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
    expect(screen.getByRole('link', { name: /Claimed \| view in Tracker/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Claim' })).not.toBeInTheDocument()
  })
})

const renderCard = (issue = feedIssue(1)) => renderWithProviders(<IssueCard issue={issue} />)
const openDetails = () => fireEvent.click(screen.getByRole('button', { name: 'Details' }))

test('normal: repo, level, difficulty, points, health, community files, competition and reasons', () => {
  mockApi({})
  renderCard(feedIssue(1, { basePoints: 80, multiplier: 1.5, effectivePoints: 120, level: 3, tier: 'MEDIUM' }))
  openDetails()
  const card = screen.getByTestId('issue-card')
  expect(within(card).getByRole('link', { name: 'acme/app' })).toHaveAttribute('href', 'https://github.com/acme/app')
  expect(within(card).getByText('L3')).toBeInTheDocument()
  expect(within(card).getByText('Medium')).toBeInTheDocument()
  expect(within(card).getByTestId('points')).toHaveTextContent('80 × 1.5 = 120 XP')
  expect(within(card).getByTestId('health')).toHaveTextContent('77/100')
  expect(within(card).getByTestId('signals')).toHaveTextContent('65% PRs merged')
  expect(within(card).getByTestId('language')).toHaveTextContent('Java')
  expect(within(card).getByText('with Spring')).toBeInTheDocument()
  expect(within(card).getByText('Contributing guide').closest('span')).toHaveTextContent('(yes)')
  expect(within(card).getByText('Code of conduct').closest('span')).toHaveTextContent('(no)')
  expect(within(card).getByText(/Java match/)).toBeInTheDocument()
  expect(within(card).queryByRole('alert')).not.toBeInTheDocument()
})

test('below your level: shows the 50% formula', () => {
  mockApi({})
  renderCard(feedIssue(1, { basePoints: 70, multiplier: 1, effectivePoints: 35, belowLevel: true }))
  openDetails()
  expect(screen.getByTestId('points')).toHaveTextContent('70 × 1 × ½ = 35 XP')
})

test('locked: greyed out with the XP needed', () => {
  mockApi({})
  renderCard(feedIssue(1, { locked: true, unlocksAt: 700, level: 4 }))
  const card = screen.getByTestId('issue-card')
  expect(card).toHaveAttribute('data-locked', 'true')
  expect(within(card).getByRole('button', { name: 'Claim' })).toBeDisabled()
  expect(screen.getByText('Unlocks at 700 XP')).toBeInTheDocument()
})

test('stale: unknown repo health and an old check are flagged', () => {
  mockApi({})
  renderCard(feedIssue(1, { lastCheckedAt: new Date(Date.now() - 3 * 86_400_000).toISOString() }, { health: null, aiPolicy: 'MENTIONED' }))
  openDetails()
  expect(screen.getByTestId('health')).toHaveTextContent('checking…')
  expect(screen.getByText(/may be outdated \| checked 3 days ago/)).toBeInTheDocument()
  expect(screen.getByText('AI policy: read it first')).toBeInTheDocument()
})

test('warning: opening the issue re-checks it, and a new assignee or PR shows a warning', async () => {
  const api = mockApi({
    'GET /api/issues/i1/recheck': { body: { id: 'i1', state: 'open', isAssigned: true, linkedPrAttempts: 1, claimComments: 2, lastCheckedAt: new Date().toISOString(), rechecked: true } },
  })
  renderCard()
  openDetails()
  fireEvent.click(screen.getByRole('link', { name: 'Open issue' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/Someone was just assigned/)
  expect(screen.getByTestId('signals')).toHaveTextContent('Taken')
  expect(api).toHaveBeenCalledWith('/api/issues/i1/recheck', expect.anything())
})

test('Check now reports a closed issue', async () => {
  mockApi({ 'GET /api/issues/i1/recheck': { body: { id: 'i1', state: 'closed', isAssigned: false, linkedPrAttempts: 0, claimComments: 0, lastCheckedAt: new Date().toISOString(), rechecked: true } } })
  renderCard()
  openDetails()
  fireEvent.click(screen.getByRole('button', { name: 'Check now' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This issue was closed'))
})

test('with every claim slot in use, Claim is off and the card says why (Save still works)', () => {
  mockApi({})
  renderWithProviders(<IssueCard issue={feedIssue(1)} claimsFull={5} />)
  expect(screen.getByRole('button', { name: 'Claim' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
  expect(screen.getByText(/All 5 of your claim slots are in use/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'go Pro' })).toHaveAttribute('href', '/plans')
})

test('competition reads at a glance', () => {
  mockApi({})
  renderCard(feedIssue(1, { claimComments: 2 }))
  expect(screen.getByText('2 people asked')).toBeInTheDocument()
})

test('stays short until Details is opened: the summary line carries the key signals', () => {
  mockApi({})
  renderCard(feedIssue(1, { claimComments: 2 }))
  expect(screen.getByTestId('signals')).toHaveTextContent('65% PRs merged')
  expect(screen.getByTestId('signals')).toHaveTextContent('2 people asked')
  expect(screen.queryByTestId('health')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Check now' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Details' }))
  expect(screen.getByRole('button', { name: 'Details' })).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByTestId('health')).toBeInTheDocument()
})

test('level and XP sit together on the top right; the footer says when the repo last had a commit', () => {
  mockApi({})
  renderCard(feedIssue(1, { level: 3, effectivePoints: 120 }))
  const card = screen.getByTestId('issue-card')
  expect(within(card).getByText('L3')).toBeInTheDocument()
  expect(within(card).getByText('120')).toBeInTheDocument()
  expect(within(card).getByText('last committed 1 day ago')).toBeInTheDocument()
})

test('shows real frameworks by name, not noise like github-actions', () => {
  mockApi({})
  renderCard(feedIssue(1, {}, { detectedTech: ['github-actions', 'react', 'node'], primaryLanguage: 'TypeScript' }))
  expect(screen.getByText('with React')).toBeInTheDocument() // Node.js says nothing new on a TypeScript repo
  expect(screen.queryByText(/github-actions/)).not.toBeInTheDocument()
})

test('Details is about the repo: description, key facts, community files, what it is built with', () => {
  mockApi({})
  renderCard()
  openDetails()
  expect(screen.getByText('About acme/app')).toBeInTheDocument()
  expect(screen.getByText('A small app for testing')).toBeInTheDocument()
  const fact = (label: string) => screen.getByText(label).parentElement!
  expect(fact('Contributors')).toHaveTextContent('42')
  expect(fact('Open issues')).toHaveTextContent('7')
  expect(fact('First reply')).toHaveTextContent('~30h')
  expect(fact('Started')).toHaveTextContent('2019')
  expect(screen.getByText('#cli')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Website/ })).toHaveAttribute('href', 'https://acme.dev')
  // Nothing about messages or reading lists here: those are in Docs
  expect(screen.queryByText(/Copy/)).not.toBeInTheDocument()
})
