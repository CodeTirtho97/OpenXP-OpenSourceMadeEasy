import { act, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Dashboard from './Dashboard'
import { feedIssue, meFixture, mockApi, renderWithProviders, signedIn } from '../test-utils'
import type { PullRequestSummary } from '../types/prs'
import type { Suggestions } from '../types/suggestions'
import type { Me } from '../types/user'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())

const base: Suggestions = {
  top3: [feedIssue(1, { title: 'First pick' }), feedIssue(2, { title: 'Second pick' }), feedIssue(3, { title: 'Third pick' })],
  nextUp: null,
  starterPath: null,
  weekly: { goal: 2, mergedThisWeek: 1, weekStartsAt: '2026-11-23T00:00:00Z' },
}
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
const pr = (n: number, over: Partial<PullRequestSummary> = {}): PullRequestSummary => ({
  id: `p${n}`,
  repoFullName: 'acme/app',
  number: n,
  commitSha: null,
  url: `https://github.com/acme/app/pull/${n}`,
  title: `Merged change ${n}`,
  state: 'MERGED',
  mergedAt: daysAgo(n),
  reviewState: null,
  pointsAwarded: 20,
  pointsBreakdown: null,
  awarded: true,
  scoring: null,
  verified: true,
  unclassified: false,
  tierChosen: false,
  isDocsOnly: false,
  resumeBullet: null,
  claimId: null,
  ...over,
})
const progress = { heatmap: [{ date: new Date().toISOString().slice(0, 10), count: 1, points: 20 }], dayStreak: 1, weekStreak: 2, mergedThisYear: 2 }

const render = (s: Partial<Suggestions> = {}, me: Me = meFixture, prs: PullRequestSummary[] = []) => {
  mockApi({
    ...signedIn(me),
    '/api/suggestions': { body: { ...base, ...s } },
    '/api/prs': { body: { lastSyncAt: daysAgo(1), prs } },
    '/api/progress': { body: progress },
  })
  return renderWithProviders(<Dashboard />)
}

test('shows level, XP and progress to the next level', async () => {
  render()
  expect(await screen.findByRole('heading', { level: 1, name: /Welcome back, alice\./ })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'L1 Rookie' })).toBeInTheDocument()
  expect(screen.getByTestId('total-xp')).toHaveTextContent('40')
  expect(screen.getByRole('progressbar', { name: 'Progress to the next level' })).toHaveAttribute('aria-valuenow', '40')
  expect(screen.getByText('60 XP to L2 Explorer')).toBeInTheDocument()
})

test('greets a brand-new player differently from a returning one', async () => {
  const now = new Date().toISOString()
  render({}, { ...meFixture, createdAt: now, lastLoginAt: now, lastPrSyncAt: now })
  expect(await screen.findByRole('heading', { level: 1, name: /Welcome to OpenXP, alice\./ })).toBeInTheDocument()
  expect(screen.getByText(/Your account is ready/)).toBeInTheDocument()
})

test('a returning player sees what changed since the last visit, and new merges are marked', async () => {
  localStorage.setItem('openxp:last-seen:u1', JSON.stringify({ at: daysAgo(3), xp: 0, level: 1, merged: 0 }))
  render({}, meFixture, [pr(1), pr(2), pr(9, { mergedAt: daysAgo(9) })])
  const since = await screen.findByTestId('since-last-visit')
  expect(since).toHaveTextContent('Since your last visit (3 days ago):')
  expect(await within(since).findByText('+40 XP')).toBeInTheDocument()
  expect(await within(since).findByText('3 new merges')).toBeInTheDocument()
  // Only the merges after the last visit are "new"
  const items = await screen.findAllByTestId('recent-merge')
  expect(items).toHaveLength(3)
  expect(within(items[0]).getByText('New')).toBeInTheDocument()
  expect(within(items[2]).queryByText('New')).not.toBeInTheDocument()
})

test('a returning player with nothing new is told so', async () => {
  localStorage.setItem('openxp:last-seen:u1', JSON.stringify({ at: daysAgo(2), xp: 40, level: 1, merged: 0 }))
  render()
  expect(await screen.findByText(/Nothing new since your last visit \(2 days ago\)/)).toBeInTheDocument()
})

test('shows that the sign-in sync is still running', async () => {
  render({}, { ...meFixture, lastLoginAt: new Date().toISOString(), lastPrSyncAt: daysAgo(2) })
  expect(await screen.findByText('Syncing your pull requests…')).toBeInTheDocument()
})

test('XP that arrives while the page is open updates the counter and rises off it', async () => {
  const { queryClient } = render()
  expect(await screen.findByTestId('total-xp')).toHaveTextContent('40')
  act(() => queryClient.setQueryData(['me'], { user: { ...meFixture, totalPoints: 80, progress: { ...meFixture.progress, pointsNeeded: 20, percent: 80 } } }))
  expect(await screen.findByText('+40 XP')).toBeInTheDocument()
  expect(screen.getByTestId('total-xp')).toHaveTextContent('80')
  expect(screen.getByText('20 XP to L2 Explorer')).toBeInTheDocument()
})

test('the merge log lists merges with their XP, or what they still need', async () => {
  render({}, meFixture, [pr(1), pr(2, { unclassified: true, awarded: true }), pr(3, { awarded: false, pointsAwarded: 0 }), pr(4, { state: 'OPEN', mergedAt: null })])
  const items = await screen.findAllByTestId('recent-merge')
  expect(items).toHaveLength(3)
  expect(within(items[0]).getByRole('link', { name: 'Merged change 1' })).toHaveAttribute('href', 'https://github.com/acme/app/pull/1')
  expect(within(items[0]).getByText('20 XP')).toBeInTheDocument()
  expect(within(items[1]).getByRole('link', { name: 'Pick difficulty' })).toHaveAttribute('href', '/tracker?tab=finished')
  expect(within(items[2]).getByText('Scoring…')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '1 open pull request in review' })).toHaveAttribute('href', '/tracker')
})

test('the merge log has an empty state before the first merge', async () => {
  render()
  expect(await screen.findByText('No merged pull requests yet')).toBeInTheDocument()
})

test('shows the Top 3 suggestions with their XP and reasons', async () => {
  render()
  const cards = await screen.findAllByTestId('suggestion')
  expect(cards).toHaveLength(3)
  expect(within(cards[0]).getByRole('link', { name: 'First pick' })).toHaveAttribute('href', 'https://github.com/acme/app/issues/1')
  expect(within(cards[0]).getByText('20 XP')).toBeInTheDocument()
  expect(within(cards[0]).getByText('Java match')).toBeInTheDocument()
})

test('shows the weekly quest: the goal, a slot per merge and what is left', async () => {
  render()
  expect(await screen.findByRole('heading', { name: 'Merge 2 pull requests this week' })).toBeInTheDocument()
  const bar = screen.getByRole('progressbar', { name: 'Weekly goal' })
  expect(bar).toHaveAttribute('aria-valuenow', '50')
  expect(bar).toHaveAttribute('aria-valuetext', '1 of 2 merged')
  expect(screen.getByTestId('weekly-status')).toHaveTextContent('1 of 2 merged so far.')
})

test('a completed weekly quest says so, and counts extra merges', async () => {
  render({ weekly: { goal: 1, mergedThisWeek: 3, weekStartsAt: '' } })
  expect(await screen.findByRole('heading', { name: 'Weekly quest complete' })).toBeInTheDocument()
  expect(screen.getByText('+2 extra')).toBeInTheDocument()
})

test('without a weekly goal, points to Settings', async () => {
  render({ weekly: { goal: 0, mergedThisWeek: 0, weekStartsAt: '' } })
  expect(await screen.findByRole('heading', { name: 'No weekly quest yet' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Set a goal' })).toHaveAttribute('href', '/settings')
})

test('the languages tip waits until the tutorial (which asks for them first) is gone', async () => {
  const onboarding = { languages: false, searched: false, claimed: false, done: false, dismissed: false }
  render({}, { ...meFixture, preferredLangs: [], onboarding })
  expect(await screen.findByRole('link', { name: 'Pick your languages' })).toBeInTheDocument()
  expect(screen.queryByText(/Your matches are guessing your stack/)).not.toBeInTheDocument()
})

const starterPath = (practiceDone: boolean, starterIssues = [feedIssue(9, { title: 'Fix a typo in the docs' })]): Suggestions['starterPath'] => ({
  pointsToGo: 90,
  steps: [
    { id: 'practice', title: 'Make your first practice pull request', done: practiceDone, url: 'https://github.com/firstcontributions/first-contributions' },
    { id: 'first-real', title: 'Get a pull request merged in a real project', done: false, url: null },
    { id: 'level-2', title: 'Reach Level 2 (100 XP)', done: false, url: null },
  ],
  repos: [{ fullName: 'firstcontributions/first-contributions', url: 'https://github.com/firstcontributions/first-contributions', practice: true, note: 'Practice your first PR.', description: null, stars: null, primaryLanguage: null }],
  starterIssues,
})

test('the starter path opens the current step: what to do, its reward and a button to start', async () => {
  render({ starterPath: starterPath(true) })
  expect(await screen.findByRole('heading', { name: 'Your starter path' })).toBeInTheDocument()
  expect(screen.getByText('Main quest | 1/3 done')).toBeInTheDocument()
  expect(screen.getByText('90 XP to Level 2')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: /Make your first practice pull request/ })).toHaveClass('line-through')
  expect(screen.getByText('Step 2 | you are here')).toBeInTheDocument()
  expect(screen.getByText(/claim it on Explore to lock in its XP/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Find an easy issue' })).toHaveAttribute('href', '/explore')
  expect(screen.getByText('Unlocks: Level 2 Explorer')).toBeInTheDocument()
  expect(screen.getByText('practice')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Fix a typo in the docs' })).toBeInTheDocument()
})

test('on step 1 the starter path links to the practice repo, and offers a search when no easy issues are loaded', async () => {
  render({ starterPath: starterPath(false, []) })
  expect(await screen.findByRole('link', { name: 'Open the practice repo' })).toHaveAttribute('href', 'https://github.com/firstcontributions/first-contributions')
  expect(screen.getByText(/None loaded yet/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/explore')
})

test('suggests the next issue in the repo of your latest merge', async () => {
  render({ nextUp: { basedOn: { repoFullName: 'acme/app', prNumber: 42, prUrl: 'https://github.com/acme/app/pull/42', mergedAt: '' }, issue: feedIssue(5, { title: 'A follow-up' }) } })
  expect(await screen.findByRole('heading', { name: 'Next up in acme/app' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '#42' })).toHaveAttribute('href', 'https://github.com/acme/app/pull/42')
  expect(screen.getByRole('link', { name: 'A follow-up' })).toBeInTheDocument()
})

test('points new users to Explore when there are no suggestions yet', async () => {
  render({ top3: [] })
  expect(await screen.findByText(/No suggestions yet/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Explore issues' })).toHaveAttribute('href', '/explore')
})

test('nudges users without languages to Settings', async () => {
  render({}, { ...meFixture, preferredLangs: [] })
  expect(await screen.findByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
})
