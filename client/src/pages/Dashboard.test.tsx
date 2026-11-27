import { screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Dashboard from './Dashboard'
import { feedIssue, meFixture, mockApi, renderWithProviders, signedIn } from '../test-utils'
import type { Suggestions } from '../types/suggestions'

afterEach(() => vi.unstubAllGlobals())

const base: Suggestions = {
  top3: [feedIssue(1, { title: 'First pick' }), feedIssue(2, { title: 'Second pick' }), feedIssue(3, { title: 'Third pick' })],
  nextUp: null,
  starterPath: null,
  weekly: { goal: 2, mergedThisWeek: 1, weekStartsAt: '2026-11-23T00:00:00Z' },
}
const render = (s: Partial<Suggestions> = {}, me = meFixture) => {
  mockApi({ ...signedIn(me), '/api/suggestions': { body: { ...base, ...s } } })
  return renderWithProviders(<Dashboard />)
}

test('shows level, XP and progress to the next level', async () => {
  render()
  expect(await screen.findByText('Welcome, alice!')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'L1 Rookie' })).toBeInTheDocument()
  expect(screen.getByRole('progressbar', { name: 'Progress to the next level' })).toHaveAttribute('aria-valuenow', '40')
  expect(screen.getByText('60 XP to L2 Explorer')).toBeInTheDocument()
})

test('shows the Top 3 suggestions with their XP and reasons', async () => {
  render()
  const cards = await screen.findAllByTestId('suggestion')
  expect(cards).toHaveLength(3)
  expect(within(cards[0]).getByRole('link', { name: 'First pick' })).toHaveAttribute('href', 'https://github.com/acme/app/issues/1')
  expect(within(cards[0]).getByText('20 XP')).toBeInTheDocument()
  expect(within(cards[0]).getByText('Java match')).toBeInTheDocument()
})

test('shows the weekly goal', async () => {
  render()
  expect(await screen.findByTestId('weekly')).toHaveTextContent('1 / 2')
  expect(screen.getByRole('progressbar', { name: 'Weekly goal' })).toHaveAttribute('aria-valuenow', '50')
  render({ weekly: { goal: 1, mergedThisWeek: 3, weekStartsAt: '' } })
  expect(await screen.findByText('Goal reached. Nice!')).toBeInTheDocument()
})

test('shows the starter path checklist, repos and starter issues for beginners', async () => {
  render({
    starterPath: {
      pointsToGo: 90,
      steps: [
        { id: 'practice', title: 'Make your first practice pull request', done: true, url: 'https://github.com/firstcontributions/first-contributions' },
        { id: 'first-real', title: 'Get a pull request merged in a real project', done: false, url: null },
        { id: 'level-2', title: 'Reach Level 2 (100 XP)', done: false, url: null },
      ],
      repos: [{ fullName: 'firstcontributions/first-contributions', url: 'https://github.com/firstcontributions/first-contributions', practice: true, note: 'Practice your first PR.', description: null, stars: null, primaryLanguage: null }],
      starterIssues: [feedIssue(9, { title: 'Fix a typo in the docs' })],
    },
  })
  expect(await screen.findByRole('heading', { name: 'Your starter path' })).toBeInTheDocument()
  expect(screen.getByText('90 XP to Level 2. Start here:')).toBeInTheDocument()
  expect(screen.getByText('Make your first practice pull request')).toHaveClass('line-through')
  expect(screen.getByText('practice')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Fix a typo in the docs' })).toBeInTheDocument()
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
