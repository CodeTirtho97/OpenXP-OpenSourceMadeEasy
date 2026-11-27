import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import PullRequests from './PullRequests'
import { mockApi, planFixture, renderWithProviders } from '../test-utils'
import type { PullRequestSummary } from '../types/prs'

afterEach(() => vi.unstubAllGlobals())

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
  resumeBullet: 'Contributed fix the parser to acme/app (1,000★); merged in PR #42.',
  claimId: null,
  ...over,
})
const routes = (prs: PullRequestSummary[], extra = {}) => ({ '/api/prs': { body: { lastSyncAt: new Date().toISOString(), prs } }, '/api/plan': { body: planFixture }, ...extra })
const bodyOf = (api: ReturnType<typeof mockApi>, method: string, url: string) => JSON.parse(String(api.mock.calls.find(([u, i]) => u === url && i?.method === method)![1]!.body))

test('shows merged PRs with how their XP was calculated', async () => {
  mockApi(routes([pr()]))
  renderWithProviders(<PullRequests />)
  const card = await screen.findByTestId('merged-pr')
  expect(within(card).getByRole('link', { name: '#42 Fix the parser' })).toHaveAttribute('href', 'https://github.com/acme/app/pull/42')
  expect(within(card).getByTestId('breakdown')).toHaveTextContent('80 × 1.5 + 25 (first pr in a new organisation) = 145 XP')
})

test('explains a PR that scored 0', async () => {
  mockApi(routes([pr({ pointsAwarded: 0, pointsBreakdown: { base: 50, multiplier: 1, belowLevel: false, belowLevelFactor: 1, bonuses: [], capsApplied: ['DOCS_ONLY_ABOVE_LEVEL_2'] }, isDocsOnly: true })]))
  renderWithProviders(<PullRequests />)
  expect(await screen.findByText(/0 XP: docs-only PRs stop scoring above Level 2/)).toBeInTheDocument()
  expect(screen.getByText('docs-only')).toBeInTheDocument()
})

test('Sync now reports new merges and level-ups', async () => {
  mockApi(routes([], { 'POST /api/prs/sync': { body: { checked: 3, merged: [{ repo: 'acme/app', number: 1, title: 't', points: 35, leveledUp: true }], claimsUpdated: 1, totalPoints: 135, level: 2 } } }))
  renderWithProviders(<PullRequests />)
  fireEvent.click(await screen.findByRole('button', { name: 'Sync now' }))
  expect(await screen.findByRole('status')).toHaveTextContent("1 new merge: +35 XP. Level up! You're now Level 2.")
})

test('Sync explains a used-up quota', async () => {
  mockApi(routes([], { 'POST /api/prs/sync': { status: 429, body: { code: 'QUOTA_EXCEEDED', feature: 'prSyncs', limit: 3, used: 3, resetsAt: '2026-11-28T00:00:00Z' } } }))
  renderWithProviders(<PullRequests />)
  fireEvent.click(await screen.findByRole('button', { name: 'Sync now' }))
  expect(await screen.findByText(/used all of today's PR syncs/)).toBeInTheDocument()
})

test('edits the resume bullet', async () => {
  const api = mockApi(routes([pr()], { 'PATCH /api/prs/p1': { body: { id: 'p1' } } }))
  renderWithProviders(<PullRequests />)
  fireEvent.change(await screen.findByLabelText('Resume bullet'), { target: { value: 'Fixed a parser crash affecting 2k users.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save bullet' }))
  await waitFor(() => expect(bodyOf(api, 'PATCH', '/api/prs/p1')).toEqual({ resumeBullet: 'Fixed a parser crash affecting 2k users.' }))
})

test('lets the user pick the difficulty of an unclassified PR, once', async () => {
  const api = mockApi(routes([pr({ unclassified: true })], { 'PATCH /api/prs/p1': { body: { id: 'p1' } } }))
  renderWithProviders(<PullRequests />)
  fireEvent.change(await screen.findByLabelText('Difficulty of Fix the parser'), { target: { value: 'HARD' } })
  fireEvent.click(screen.getByRole('button', { name: 'Set difficulty' }))
  await waitFor(() => expect(bodyOf(api, 'PATCH', '/api/prs/p1')).toEqual({ tier: 'HARD' }))
})

test('marks commit claims as unverified', async () => {
  mockApi(routes([pr({ verified: false, commitSha: 'abcdef1234567', title: 'Fix typo' })]))
  renderWithProviders(<PullRequests />)
  expect(await screen.findByText('unverified')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Commit abcdef1 Fix typo' })).toBeInTheDocument()
})

test('exports: Markdown for everyone, LaTeX only on Pro', async () => {
  mockApi(routes([pr()]))
  const { unmount } = renderWithProviders(<PullRequests />)
  expect(await screen.findByRole('link', { name: 'Export Markdown' })).toHaveAttribute('href', '/api/export/resume.md')
  expect(screen.getByText('LaTeX (Pro)')).toBeInTheDocument()
  unmount()
  mockApi(routes([pr()], { '/api/plan': { body: { ...planFixture, plan: 'pro', limits: { ...planFixture.limits, resumeFormats: ['md', 'tex'] } } } }))
  renderWithProviders(<PullRequests />)
  expect(await screen.findByRole('link', { name: 'Export LaTeX' })).toHaveAttribute('href', '/api/export/resume.tex')
})

test('claims a commit and shows why it was refused', async () => {
  mockApi(routes([], { 'POST /api/prs/claim': { status: 403, body: { code: 'NOT_YOUR_COMMIT', error: 'That commit was authored by someone else.' } } }))
  renderWithProviders(<PullRequests />)
  fireEvent.click(await screen.findByText(/Merged by rebase or cherry-pick/))
  fireEvent.change(screen.getByLabelText('Commit link'), { target: { value: 'https://github.com/a/b/commit/abc1234' } })
  fireEvent.click(screen.getByRole('button', { name: 'Claim commit' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('authored by someone else')
})

test('empty state explains how PRs show up', async () => {
  mockApi(routes([]))
  renderWithProviders(<PullRequests />)
  expect(await screen.findByText(/No pull requests yet/)).toBeInTheDocument()
})
