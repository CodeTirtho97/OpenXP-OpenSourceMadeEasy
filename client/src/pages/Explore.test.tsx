import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import Explore from './Explore'
import { mockApi, renderWithProviders, signedIn } from '../test-utils'
import type { IssueSummary, SearchStatus } from '../types/search'

afterEach(() => vi.unstubAllGlobals())

const KEY = 'lang=java|minStars=100|topics='
const status = (over: Partial<SearchStatus> = {}): SearchStatus => ({
  searchKey: KEY,
  status: 'DONE',
  fetchedAt: '2026-11-27T10:00:00Z',
  error: null,
  hasResults: true,
  ...over,
})
const issue = (n: number, over: Partial<IssueSummary> = {}): IssueSummary => ({
  id: `i${n}`,
  number: n,
  title: `Fix bug number ${n}`,
  url: `https://github.com/acme/app/issues/${n}`,
  state: 'open',
  labels: ['good-first-issue'],
  level: 2,
  tier: 'EASY',
  basePoints: 20,
  difficultySource: 'AUTO',
  isDocsOnly: false,
  commentsCount: 1,
  claimComments: 0,
  linkedPrAttempts: 0,
  isAssigned: false,
  createdAtGh: new Date().toISOString(),
  lastCheckedAt: new Date().toISOString(),
  repo: { fullName: 'acme/app', stars: 1234, health: 77, primaryLanguage: 'Java', isPractice: false },
  ...over,
})
const issuesPage = { issues: [issue(1), issue(2, { claimComments: 2, tier: 'HARD', level: 3 })], total: 2, page: 1, pageSize: 30 }

function Url() {
  return <p data-testid="url">{useLocation().search}</p>
}
function renderExplore(route = '/explore') {
  return renderWithProviders(
    <Routes>
      <Route
        path="/explore"
        element={
          <>
            <Explore />
            <Url />
          </>
        }
      />
    </Routes>,
    { route },
  )
}
/** Waits until the profile loaded and the preferred language (Java) is preselected. */
async function ready() {
  const java = await screen.findByRole('button', { name: 'Java' })
  await waitFor(() => expect(java).toHaveAttribute('aria-pressed', 'true'))
}
const posts = (api: ReturnType<typeof mockApi>) =>
  api.mock.calls.filter(([url, init]) => url === '/api/search' && init?.method === 'POST').map(([, init]) => JSON.parse(String(init!.body)))

test('starts from the preferred languages and searches; cached results show right away', async () => {
  const api = mockApi({ ...signedIn(), 'POST /api/search': { body: status() }, '/api/search/status*': { body: status() }, '/api/issues*': { body: issuesPage } })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByText('#1 Fix bug number 1')).toBeInTheDocument()
  expect(posts(api)[0]).toEqual({ languages: ['Java'], minStars: 100, topics: [], force: false })
  expect(screen.getByTestId('url')).toHaveTextContent('?languages=Java&minStars=100')
  expect(screen.getByText('2 asked to work on it')).toBeInTheDocument()
  expect(screen.getAllByText('no competition yet')).toHaveLength(1)
})

test('shows progress while GitHub is fetched, then the results', async () => {
  let polls = 0
  mockApi({
    ...signedIn(),
    'POST /api/search': { body: status({ status: 'PENDING', step: 'queued', hasResults: false, fetchedAt: null }) },
    '/api/search/status*': () => ({ body: ++polls < 2 ? status({ status: 'RUNNING', step: 'issues', hasResults: false, fetchedAt: null }) : status() }),
    '/api/issues*': { body: issuesPage },
  })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByRole('status')).toHaveTextContent(/Fetching fresh results/)
  expect(await screen.findByText('#2 Fix bug number 2', undefined, { timeout: 5000 })).toBeInTheDocument()
  expect(screen.queryByText(/Fetching fresh results/)).not.toBeInTheDocument()
}, 8000)

test('a bookmarked search loads its results without starting a fetch', async () => {
  const api = mockApi({ ...signedIn(), '/api/search/status*': { body: status() }, '/api/issues*': { body: issuesPage } })
  renderExplore('/explore?languages=Java&minStars=100')
  expect(await screen.findByText('#1 Fix bug number 1')).toBeInTheDocument()
  expect(posts(api)).toHaveLength(0)
  expect(screen.getByText(/2 open issues/)).toBeInTheDocument()
})

test('Refresh now forces a new fetch', async () => {
  const api = mockApi({ ...signedIn(), '/api/search/status*': { body: status() }, '/api/issues*': { body: issuesPage }, 'POST /api/search': { body: status({ status: 'PENDING' }) } })
  renderExplore('/explore?languages=Java&minStars=100')
  fireEvent.click(await screen.findByRole('button', { name: 'Refresh now' }))
  await waitFor(() => expect(posts(api)[0]).toMatchObject({ force: true }))
})

test('respects the plan language limit in the picker', async () => {
  mockApi({ ...signedIn() })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Python' })) // Java preselected + Python = 2
  await waitFor(() => expect(screen.getByRole('button', { name: 'Go' })).toBeDisabled())
  expect(screen.getByText(/up to 2 on your plan/)).toBeInTheDocument()
})

test('explains a used-up quota', async () => {
  mockApi({
    ...signedIn(),
    '/api/search/status*': { body: status({ status: 'NONE', hasResults: false, fetchedAt: null }) },
    'POST /api/search': { status: 429, body: { code: 'QUOTA_EXCEEDED', feature: 'freshFetches', limit: 10, used: 10, resetsAt: '2026-11-28T00:00:00Z', error: 'out' } },
  })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByText(/used all of today's fresh GitHub searches/)).toBeInTheDocument()
})

test('says when it shows older shared results because the quota is used up', async () => {
  mockApi({ ...signedIn(), 'POST /api/search': { body: status({ stale: true }) }, '/api/search/status*': { body: status() }, '/api/issues*': { body: issuesPage } })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByText(/out of fresh searches for today/)).toBeInTheDocument()
})

test('shows a failed fetch', async () => {
  mockApi({ ...signedIn(), '/api/search/status*': { body: status({ status: 'FAILED', error: 'GitHub rate limit reached. Try again in about 5 minute(s).', hasResults: false, fetchedAt: null }) } })
  renderExplore('/explore?languages=Java&minStars=100')
  expect(await screen.findByRole('alert')).toHaveTextContent(/rate limit/)
})
