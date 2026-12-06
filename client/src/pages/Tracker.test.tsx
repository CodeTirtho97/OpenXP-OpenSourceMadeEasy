import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Tracker from './Tracker'
import { mockApi as baseMockApi, planFixture, renderWithProviders } from '../test-utils'
import type { Claim, ClaimEvidence, ClaimsList } from '../types/claims'
import type { PullRequestSummary } from '../types/prs'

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

const pr = (over: Partial<PullRequestSummary> = {}): PullRequestSummary => ({
  id: 'p1',
  repoFullName: 'acme/app',
  number: 42,
  commitSha: null,
  url: 'https://github.com/acme/app/pull/42',
  title: 'Fix the parser',
  state: 'MERGED',
  mergedAt: new Date(Date.now() - 86_400_000).toISOString(),
  reviewState: null,
  pointsAwarded: 145,
  pointsBreakdown: { base: 80, multiplier: 1.5, belowLevel: false, belowLevelFactor: 1, bonuses: [{ name: 'First PR in a new organisation', points: 25 }], capsApplied: [] },
  awarded: true,
  scoring: { level: 3, tier: 'MEDIUM', userLevel: 3, isPractice: false },
  verified: true,
  unclassified: false,
  tierChosen: false,
  isDocsOnly: false,
  resumeBullet: 'Fixed the parser in acme/app; merged in PR #42.',
  claimId: null,
  ...over,
})

/** Claims and PRs for the page, plus any extra routes. */
const mockApi = ({ claims = [] as Claim[], prs = [] as PullRequestSummary[], listOver = {} as Partial<ClaimsList>, routes = {} } = {}) =>
  baseMockApi({
    '/api/claims': { body: list(claims, listOver) },
    '/api/prs': { body: { lastSyncAt: null, prs } },
    '/api/plan': { body: planFixture },
    'POST /api/claims/check': { body: { checked: 0, moved: 0 } },
    ...routes,
  })
const bodyOf = (api: ReturnType<typeof baseMockApi>, method: string, url: string) => JSON.parse(String(api.mock.calls.find(([u, i]) => u === url && i?.method === method)![1]!.body))

// ---- Racing ----------------------------------------------------------------------------------------

const ev = (over: Partial<ClaimEvidence> = {}): ClaimEvidence => ({ asked: null, goAhead: null, pr: null, issueOpen: true, checkedAt: new Date().toISOString(), ...over })
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
const openPr = (over: Partial<NonNullable<ClaimEvidence['pr']>> = {}): NonNullable<ClaimEvidence['pr']> => ({
  repo: 'acme/app',
  number: 51,
  url: 'https://github.com/acme/app/pull/51',
  state: 'OPEN',
  review: 'WAITING',
  checks: 'passing',
  additions: 120,
  deletions: 30,
  files: 4,
  ...over,
})
const patched = (api: ReturnType<typeof baseMockApi>) => api.mock.calls.some(([, i]) => i?.method === 'PATCH')
/** Opens a lane's Details modal and returns it. */
const openDetails = async (lane?: HTMLElement) => {
  fireEvent.click(lane ? within(lane).getByRole('button', { name: 'Details' }) : (await screen.findAllByRole('button', { name: 'Details' }))[0])
  return screen.getByRole('dialog')
}

test('each lane shows the issue, one stat plate (level, difficulty, XP) and a bubble on the step you are at', async () => {
  mockApi({ claims: [claim('a'), claim('b', { state: 'PR_OPEN', expectedPoints: 50, evidence: ev({ pr: openPr() }) })], listOver: { active: 2 } })
  renderWithProviders(<Tracker />)
  const lanes = await screen.findAllByTestId('lane')
  expect(lanes).toHaveLength(2)
  // Closest to merge first (the default order): b has a PR open, a hasn't started
  expect(within(lanes[0]).getByText('Waiting for review.')).toBeInTheDocument()
  expect(within(lanes[1]).getByRole('link', { name: 'Task a' })).toHaveAttribute('href', 'https://github.com/acme/app/issues/a')
  expect(within(lanes[1]).getByText('Level 2')).toBeInTheDocument()
  expect(within(lanes[1]).getByText('Easy')).toBeInTheDocument()
  expect(within(lanes[1]).getByText('30 XP')).toBeInTheDocument()
  const bubble = within(lanes[1]).getByTestId('step-bubble')
  expect(within(bubble).getByText('Ask to work on it.')).toBeInTheDocument()
  expect(bubble.querySelector('[data-focus]')).toHaveAttribute('data-focus', 'accent') // the step you're on stands out
  expect(screen.getByLabelText('2 of 5 slots in use')).toBeInTheDocument()
  expect(screen.getByLabelText('80 XP on the line')).toBeInTheDocument()
})

test('opening the Tracker checks GitHub for proof', async () => {
  const api = mockApi({ claims: [claim('a')] })
  renderWithProviders(<Tracker />)
  await screen.findByTestId('lane')
  await waitFor(() => expect(api.mock.calls.some(([u, i]) => u === '/api/claims/check' && i?.method === 'POST')).toBe(true))
})

test('a claim is not "asked" until your comment is found; Check now looks again', async () => {
  const api = mockApi({ claims: [claim('a', { evidence: ev() })] })
  renderWithProviders(<Tracker />)
  const bubble = await screen.findByTestId('step-bubble')
  expect(within(bubble).getByText("We haven't found your comment yet.")).toBeInTheDocument()
  fireEvent.click(within(bubble).getByRole('button', { name: 'Check now' }))
  await waitFor(() => expect(api.mock.calls.filter(([u]) => u === '/api/claims/check').some(([, i]) => JSON.parse(String(i!.body)).force === true)).toBe(true))
})

test('tapping a step moves the bubble there; it never moves the claim', async () => {
  const api = mockApi({ claims: [claim('a')] })
  renderWithProviders(<Tracker />)
  fireEvent.click(await screen.findByRole('button', { name: 'Go-ahead: Not yet' }))
  const bubble = screen.getByTestId('step-bubble')
  expect(within(bubble).getByText('A maintainer said yes.')).toBeInTheDocument()
  expect(patched(api)).toBe(false)
})

test('the bubble shows the proof with a link; steps you marked say so', async () => {
  mockApi({
    claims: [
      claim('a', {
        state: 'ASSIGNED',
        evidence: ev({ asked: { at: daysAgo(3), url: 'https://github.com/acme/app/issues/1#c1' }, goAhead: { kind: 'reply', at: daysAgo(1), url: 'https://github.com/acme/app/issues/1#c2', by: 'mia' } }),
      }),
      claim('b', { state: 'ASSIGNED', history: [{ state: 'COMMENTED', at: daysAgo(2), by: 'claim' }, { state: 'ASSIGNED', at: daysAgo(1), by: 'you' }] }),
    ],
  })
  renderWithProviders(<Tracker />)
  const [a, b] = await screen.findAllByTestId('lane')
  expect(within(a).getByText("You're good to go. Open a pull request.")).toBeInTheDocument()
  fireEvent.click(within(a).getByRole('button', { name: 'Asked: Proved on GitHub' }))
  expect(within(a).getByText('You commented, 3 days ago')).toBeInTheDocument()
  expect(within(a).getByRole('link', { name: 'See proof' })).toHaveAttribute('href', 'https://github.com/acme/app/issues/1#c1')
  fireEvent.click(within(b).getByRole('button', { name: 'Go-ahead: Marked by you' }))
  expect(within(within(b).getByTestId('step-bubble')).getAllByText(/Marked by you/).length).toBeGreaterThan(0)
})

test('Details opens a modal with three tabs: next steps, stats and history', async () => {
  mockApi({
    claims: [
      claim('a', {
        state: 'CHANGES_REQUESTED',
        live: liveWith({ claimComments: 3, linkedPrAttempts: 2, replyHours: 30 }),
        evidence: ev({ asked: { at: daysAgo(5), url: 'https://github.com/acme/app/issues/1#c1' }, pr: openPr({ review: 'CHANGES_REQUESTED', checks: 'failing' }) }),
      }),
    ],
  })
  renderWithProviders(<Tracker />)
  expect(await screen.findByText('Changes asked. Update your PR.')).toBeInTheDocument()
  const dialog = await openDetails()
  expect(within(dialog).getByText('Reply to every comment, even with "Done"')).toBeInTheDocument() // a tip for Review
  fireEvent.click(within(dialog).getByRole('tab', { name: 'Stats' }))
  expect(within(dialog).getByText('checks failing')).toBeInTheDocument()
  expect(within(dialog).getByText('2 others asked | 1 rival PR')).toBeInTheDocument()
  expect(within(dialog).getByText(/20 × 1.5/)).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('tab', { name: 'History' }))
  expect(within(dialog).getByRole('link', { name: /You commented on the issue/ })).toHaveAttribute('href', 'https://github.com/acme/app/issues/1#c1')
  expect(within(dialog).getByText('Claimed the issue')).toBeInTheDocument()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('marking a step yourself (in Details) asks for confirmation first', async () => {
  const api = mockApi({ claims: [claim('a')], routes: { 'PATCH /api/claims/a': { body: { id: 'a', state: 'COMMENTED' } } } })
  renderWithProviders(<Tracker />)
  await screen.findByTestId('lane')
  const dialog = await openDetails()
  fireEvent.click(within(dialog).getAllByRole('button', { name: 'Mark it yourself' })[0])
  expect(within(dialog).getByText('Mark "Asked" as done without proof?')).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(patched(api)).toBe(false)
  fireEvent.click(within(dialog).getAllByRole('button', { name: 'Mark it yourself' })[0])
  fireEvent.click(within(dialog).getByRole('button', { name: 'Yes, mark it done' }))
  await waitFor(() => expect(bodyOf(api, 'PATCH', '/api/claims/a')).toEqual({ state: 'COMMENTED' }))
})

test('a week without a reply suggests a follow-up', async () => {
  mockApi({ claims: [claim('a', { evidence: ev({ asked: { at: daysAgo(10), url: 'u' } }) })] })
  renderWithProviders(<Tracker />)
  expect(await screen.findByText('No reply for 10 days. A follow-up is fine now.')).toBeInTheDocument()
})

test('once a PR exists there is nothing to mark, and a tip if it does not close the issue', async () => {
  mockApi({
    claims: [
      claim('a', {
        state: 'PR_OPEN',
        pr: { url: 'https://github.com/acme/app/pull/9', number: 9, title: 't', state: 'OPEN', reviewState: null, pointsAwarded: 0, pointsBreakdown: null, awarded: false, verified: true, closesIssue: false },
      }),
    ],
  })
  renderWithProviders(<Tracker />)
  await screen.findByTestId('lane')
  expect(screen.getByText(/Write "Fixes #1" in your PR/)).toBeInTheDocument()
  expect(within(screen.getByTestId('step-bubble')).getByRole('link', { name: 'Open PR' })).toHaveAttribute('href', 'https://github.com/acme/app/pull/9')
  const dialog = await openDetails()
  expect(within(dialog).queryByRole('button', { name: 'Mark it yourself' })).not.toBeInTheDocument()
})

test('a PR merged on GitHub but not synced yet asks for a sync', async () => {
  mockApi({ claims: [claim('a', { state: 'PR_OPEN', evidence: ev({ asked: { at: daysAgo(5), url: 'u' }, pr: openPr({ state: 'MERGED', review: 'APPROVED' }) }) })] })
  renderWithProviders(<Tracker />)
  expect(await screen.findByText('Merged! Sync now to collect your XP.')).toBeInTheDocument()
})

test('How it works explains the steps, the proof and what tapping does', async () => {
  mockApi({ claims: [claim('a')] })
  renderWithProviders(<Tracker />)
  fireEvent.click((await screen.findAllByRole('button', { name: 'How it works' }))[0])
  expect(screen.getByRole('dialog')).toHaveTextContent('Every claim is a branch')
})

test('removes a claim only after confirming in place', async () => {
  const api = mockApi({ claims: [claim('a')], routes: { 'DELETE /api/claims/a': { body: { ok: true } } } })
  renderWithProviders(<Tracker />)
  fireEvent.click(await screen.findByRole('button', { name: 'Remove Task a' }))
  fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
  expect(api.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Remove Task a' }))
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
  await waitFor(() => expect(api.mock.calls.some(([url, init]) => url === '/api/claims/a' && init?.method === 'DELETE')).toBe(true))
})

test('flags hazards: a rival PR, a closed issue and a vanished issue', async () => {
  mockApi({
    claims: [claim('a', { live: liveWith({ linkedPrAttempts: 1 }) }), claim('b', { live: liveWith({ state: 'closed' }), state: 'ASSIGNED' }), claim('c', { live: null, state: 'COMMENTED' })],
  })
  renderWithProviders(<Tracker />)
  expect(await screen.findByText('Someone else opened a PR.')).toBeInTheDocument()
  expect(screen.getByText('The issue was closed.')).toBeInTheDocument()
  expect(screen.getByText(/Gone from search results/)).toBeInTheDocument()
})

test('explains the slot limit when marking a step needs a free slot', async () => {
  mockApi({ claims: [claim('a', { state: 'COMMENTED' })], routes: { 'PATCH /api/claims/a': { status: 403, body: { code: 'PLAN_LIMIT', feature: 'maxActiveClaims', limit: 5 } } } })
  renderWithProviders(<Tracker />)
  await screen.findByTestId('lane')
  const dialog = await openDetails()
  fireEvent.click(within(dialog).getAllByRole('button', { name: 'Mark it yourself' })[0])
  fireEvent.click(within(dialog).getByRole('button', { name: 'Yes, mark it done' }))
  expect(await within(dialog).findByText(/doesn't include more issues to work on at once/)).toBeInTheDocument()
})

test('with nothing racing, the empty branch points to Explore', async () => {
  mockApi({ listOver: { active: 0 } })
  renderWithProviders(<Tracker />)
  expect(await screen.findByText('No races yet')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Explore issues' })).toHaveAttribute('href', '/explore')
})

test('lists open PRs that are not part of a race', async () => {
  mockApi({ claims: [claim('a')], prs: [pr({ id: 'o1', state: 'OPEN', mergedAt: null, title: 'Add dark mode', reviewState: 'CHANGES_REQUESTED' })] })
  renderWithProviders(<Tracker />)
  expect(await screen.findByRole('link', { name: 'Add dark mode' })).toBeInTheDocument()
  expect(screen.getByText('changes asked')).toBeInTheDocument()
})


// ---- Tabs ------------------------------------------------------------------------------------------

test('tabs count each group, and Retired lists closed claims', async () => {
  mockApi({ claims: [claim('a'), claim('z', { state: 'CLOSED' })], prs: [pr()] })
  renderWithProviders(<Tracker />)
  expect(await screen.findByRole('tab', { name: /Racing\s*1/ })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('tab', { name: /Finished\s*1/ })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('tab', { name: /Retired\s*1/ }))
  const row = await screen.findByTestId('retired')
  expect(within(row).getByRole('link', { name: 'Task z' })).toBeInTheDocument()
  expect(screen.queryByTestId('lane')).not.toBeInTheDocument()
})

// ---- Finished (trophy shelf) -----------------------------------------------------------------------

const openFinished = () => renderWithProviders(<Tracker />, { route: '/tracker?tab=finished' })

test('the Finished tab shows each merged PR as a trophy with how its XP was worked out', async () => {
  mockApi({ prs: [pr()] })
  openFinished()
  const trophy = await screen.findByTestId('trophy')
  expect(within(trophy).getByRole('link', { name: '#42 Fix the parser' })).toHaveAttribute('href', 'https://github.com/acme/app/pull/42')
  expect(within(trophy).getByTestId('breakdown')).toHaveTextContent('80 × 1.5 + 25 (first pr in a new organisation) = 145 XP')
  expect(screen.getByRole('link', { name: 'Markdown' })).toHaveAttribute('href', '/api/export/resume.md')
})

test('explains a trophy that scored 0, and marks docs-only and unverified work', async () => {
  mockApi({
    prs: [
      pr({ pointsAwarded: 0, pointsBreakdown: { base: 50, multiplier: 1, belowLevel: false, belowLevelFactor: 1, bonuses: [], capsApplied: ['DOCS_ONLY_ABOVE_LEVEL_2'] }, isDocsOnly: true }),
      pr({ id: 'p2', verified: false, commitSha: 'abcdef1234567', title: 'Fix typo' }),
    ],
  })
  openFinished()
  expect(await screen.findByText(/0 XP: docs-only PRs stop scoring above Level 2/)).toBeInTheDocument()
  expect(screen.getByText('docs')).toBeInTheDocument()
  expect(screen.getByText('unverified')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Commit abcdef1 Fix typo/ })).toBeInTheDocument()
})

test('edits the resume line', async () => {
  const api = mockApi({ prs: [pr()], routes: { 'PATCH /api/prs/p1': { body: { id: 'p1' } } } })
  openFinished()
  fireEvent.click(await screen.findByRole('button', { name: 'Resume line' }))
  fireEvent.change(screen.getByLabelText('Resume line'), { target: { value: 'Fixed a parser crash affecting 2k users.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(bodyOf(api, 'PATCH', '/api/prs/p1')).toEqual({ resumeBullet: 'Fixed a parser crash affecting 2k users.' }))
})

test('lets the player pick the difficulty of an unclassified PR', async () => {
  const api = mockApi({ prs: [pr({ unclassified: true })], routes: { 'PATCH /api/prs/p1': { body: { id: 'p1' } } } })
  openFinished()
  fireEvent.change(await screen.findByLabelText('Difficulty of Fix the parser'), { target: { value: 'HARD' } })
  fireEvent.click(screen.getByRole('button', { name: 'Set difficulty' }))
  await waitFor(() => expect(bodyOf(api, 'PATCH', '/api/prs/p1')).toEqual({ tier: 'HARD' }))
})

test('adds a commit that was merged without a PR', async () => {
  const api = mockApi({ routes: { 'POST /api/prs/claim': { body: { prId: 'c1' } } } })
  openFinished()
  fireEvent.change(await screen.findByLabelText('Commit link'), { target: { value: 'https://github.com/acme/app/commit/abc1234' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add commit' }))
  await waitFor(() => expect(bodyOf(api, 'POST', '/api/prs/claim')).toEqual({ commitUrl: 'https://github.com/acme/app/commit/abc1234' }))
  expect(await screen.findByText('Added. XP is in.')).toBeInTheDocument()
})

// ---- Sync ------------------------------------------------------------------------------------------

test('Sync now reports new merges and level-ups', async () => {
  mockApi({ routes: { 'POST /api/prs/sync': { body: { checked: 3, merged: [{ repo: 'acme/app', number: 1, title: 't', points: 35, leveledUp: true }], claimsUpdated: 1, totalPoints: 135, level: 2 } } } })
  renderWithProviders(<Tracker />)
  fireEvent.click(await screen.findByRole('button', { name: 'Sync now' }))
  expect(await screen.findByRole('status')).toHaveTextContent("1 new merge, +35 XP. Level up! You're now L2.")
})

test('Sync explains a used-up quota', async () => {
  mockApi({ routes: { 'POST /api/prs/sync': { status: 429, body: { code: 'QUOTA_EXCEEDED', feature: 'prSyncs', limit: 3, used: 3, resetsAt: '2026-11-28T00:00:00Z' } } } })
  renderWithProviders(<Tracker />)
  fireEvent.click(await screen.findByRole('button', { name: 'Sync now' }))
  expect(await screen.findByText(/used all of today's PR syncs/)).toBeInTheDocument()
})

test('the merge node explains that its XP is earned only after a verified merge', async () => {
  mockApi({ claims: [claim('a')] })
  renderWithProviders(<Tracker />)
  const lane = await screen.findByTestId('lane')
  expect(within(lane).getByText('30 XP on merge')).toBeInTheDocument()
  expect(within(lane).getByText(/Earned only once every step is done and your PR is merged/)).toBeInTheDocument()
})

test('each tab can be sorted, and the order is kept in the URL', async () => {
  mockApi({
    claims: [claim('a', { expectedPoints: 90 }), claim('b', { state: 'PR_OPEN', expectedPoints: 20, evidence: ev({ pr: openPr() }) })],
    listOver: { active: 2 },
  })
  renderWithProviders(<Tracker />)
  const firstTitle = () => within(screen.getAllByTestId('lane')[0]).getAllByRole('link')[0]
  await waitFor(() => expect(firstTitle()).toHaveTextContent('Task b')) // closest to merge
  fireEvent.change(screen.getByRole('combobox', { name: /Sort/ }), { target: { value: 'xp' } })
  await waitFor(() => expect(firstTitle()).toHaveTextContent('Task a')) // most XP
  expect(within(screen.getByRole('combobox', { name: /Sort/ })).getAllByRole('option').map((o) => o.textContent)).toEqual(['Closest to merge', 'Needs attention', 'Most XP', 'Newest claim'])
})

test('every empty tab has its own scene', async () => {
  mockApi({ claims: [] })
  renderWithProviders(<Tracker />)
  expect(await screen.findByTestId('empty-racing')).toHaveTextContent('Your spot on the grid is waiting')
  expect(screen.queryByRole('combobox', { name: /Sort/ })).not.toBeInTheDocument() // nothing to sort
  fireEvent.click(screen.getByRole('tab', { name: /Retired/ }))
  expect(await screen.findByTestId('empty-retired')).toHaveTextContent('Nothing retired')
  fireEvent.click(screen.getByRole('tab', { name: /Finished/ }))
  expect(await screen.findByTestId('empty-finished')).toHaveTextContent('The podium is set')
})

test('sync status sits under the buttons as two quiet chips', async () => {
  mockApi({ claims: [claim('a')] })
  renderWithProviders(<Tracker />)
  const status = await screen.findByTestId('sync-status')
  await waitFor(() => expect(status).toHaveTextContent(/synced|not synced yet|checking GitHub/))
})

test('the Watchlist tab counts watched pull requests and saved issues together', async () => {
  const watched = { id: 'w1', repoFullName: 'acme/app', number: 5, url: 'https://github.com/acme/app/pull/5', title: 'Add the exporter', state: 'OPEN', author: 'carol', comments: 0, changedFiles: 2, mergedAt: null, prUpdatedAt: null, checkedAt: new Date().toISOString(), unavailable: false, addedAt: new Date().toISOString() }
  mockApi({
    claims: [claim('s1', { state: 'WATCHING' })],
    routes: { '/api/watch': { body: { prs: [watched], limit: 5 } }, 'POST /api/watch/refresh': { body: { prs: [watched], limit: 5, checked: 0 } } },
  })
  renderWithProviders(<Tracker />, { route: '/tracker?tab=watchlist' })
  expect(await screen.findByText('Add the exporter')).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: /Watchlist/ })).toHaveAttribute('aria-selected', 'true')
  await waitFor(() => expect(screen.getByRole('tab', { name: /Watchlist/ })).toHaveTextContent('2')) // 1 pull request + 1 saved issue
})

test('Racing shows only claimed issues; saved ones live in the Watchlist tab', async () => {
  mockApi({ claims: [claim('r1', { state: 'COMMENTED' }), claim('s1', { state: 'WATCHING' })] })
  renderWithProviders(<Tracker />)
  expect(await screen.findAllByTestId('lane')).toHaveLength(1)
})
