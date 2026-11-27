import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Explore from './Explore'
import { feedIssue, feedResponse, meFixture, mockApi, renderWithProviders, signedIn } from '../test-utils'
import type { SearchStatus } from '../types/search'

beforeEach(() => localStorage.clear())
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
const feed = feedResponse([feedIssue(1), feedIssue(2, { claimComments: 2, tier: 'HARD' })])
const SEARCHED = '/explore?languages=Java&minStars=100'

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
const feedCalls = (api: ReturnType<typeof mockApi>) => api.mock.calls.map(([url]) => String(url)).filter((u) => u.startsWith('/api/issues?'))
const withResults = { ...signedIn(), '/api/search/status*': { body: status() }, '/api/issues*': { body: feed }, '/api/presets': { body: { presets: [], limit: 0 } } }

test('starts from the preferred languages and searches; cached results show right away', async () => {
  const api = mockApi({ ...withResults, 'POST /api/search': { body: status() } })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByText('#1 Fix bug number 1')).toBeInTheDocument()
  expect(posts(api)[0]).toEqual({ languages: ['Java'], minStars: 100, topics: [], force: false })
  expect(screen.getByTestId('url')).toHaveTextContent('?languages=Java&minStars=100')
  expect(screen.getByText('2 asked to work on it')).toBeInTheDocument()
  expect(screen.getByText(/2 issues for you at L2/)).toBeInTheDocument()
})

test('shows progress while GitHub is fetched, then the results', async () => {
  let polls = 0
  mockApi({
    ...withResults,
    'POST /api/search': { body: status({ status: 'PENDING', step: 'queued', hasResults: false, fetchedAt: null }) },
    '/api/search/status*': () => ({ body: ++polls < 2 ? status({ status: 'RUNNING', step: 'issues', hasResults: false, fetchedAt: null }) : status() }),
  })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByRole('status')).toHaveTextContent(/Fetching fresh results/)
  expect(await screen.findByText('#2 Fix bug number 2', undefined, { timeout: 5000 })).toBeInTheDocument()
  expect(screen.queryByText(/Fetching fresh results/)).not.toBeInTheDocument()
}, 8000)

test('a bookmarked search with filters loads its results without starting a fetch', async () => {
  const api = mockApi(withResults)
  renderExplore(`${SEARCHED}&tiers=EASY&sort=newest`)
  expect(await screen.findByText('#1 Fix bug number 1')).toBeInTheDocument()
  expect(posts(api)).toHaveLength(0)
  expect(feedCalls(api)[0]).toContain('tiers=EASY')
  expect(feedCalls(api)[0]).toContain('sort=newest')
  expect(screen.getByRole('checkbox', { name: 'Easy' })).toBeChecked()
})

test('changing filters and sort re-queries the feed only (no GitHub search) and updates the URL', async () => {
  const api = mockApi(withResults)
  renderExplore(SEARCHED)
  await screen.findByText('#1 Fix bug number 1')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Hard' }))
  await waitFor(() => expect(feedCalls(api).some((u) => u.includes('tiers=HARD'))).toBe(true))
  fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'points' } })
  await waitFor(() => expect(feedCalls(api).some((u) => u.includes('sort=points') && u.includes('tiers=HARD'))).toBe(true))
  fireEvent.click(screen.getByRole('button', { name: /^bug/ })) // label facet
  await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('labels=bug'))
  fireEvent.change(screen.getByLabelText('Min stars'), { target: { value: '500' } })
  await waitFor(() => expect(feedCalls(api).some((u) => u.includes('minStars=500'))).toBe(true)) // view filter → API name
  expect(screen.getByTestId('url')).toHaveTextContent('languages=Java&minStars=100') // the search itself is unchanged
  expect(posts(api)).toHaveLength(0)
})

test('Clear all filters keeps the search', async () => {
  mockApi(withResults)
  renderExplore(`${SEARCHED}&tiers=EASY&labels=bug`)
  await screen.findByText('#1 Fix bug number 1')
  fireEvent.click(screen.getByRole('button', { name: 'Clear all filters' }))
  await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('?languages=Java&minStars=100'))
})

test('offers ways to widen a short list', async () => {
  const api = mockApi({ ...withResults, '/api/issues*': { body: feedResponse([feedIssue(1)], { widenSuggestions: ['clearFilters', 'showEasier', 'minStars'] }) }, 'POST /api/search': { body: status() } })
  renderExplore(`${SEARCHED}&tiers=EASY`)
  await screen.findByTestId('widen')
  fireEvent.click(screen.getByRole('button', { name: 'Include easier levels (50% XP)' }))
  await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('showEasier=true'))
  fireEvent.click(screen.getByRole('button', { name: 'Search smaller repos too' }))
  await waitFor(() => expect(posts(api)[0]).toMatchObject({ minStars: 10 }))
})

test('remembers recent filter combinations in this browser', async () => {
  mockApi(withResults)
  renderExplore(`${SEARCHED}&tiers=EASY`)
  await screen.findByText('#1 Fix bug number 1')
  await waitFor(() => expect(JSON.parse(localStorage.getItem('openxp.recentFilters') ?? '[]')).toEqual(['tiers=EASY']))
  expect(screen.getByRole('button', { name: 'tiers: EASY' })).toBeInTheDocument()
})

test('saving a preset on the Free plan explains it is a Pro feature', async () => {
  mockApi({ ...withResults, 'POST /api/presets': { status: 403, body: { code: 'PLAN_LIMIT', feature: 'maxSavedPresets', limit: 0, requiredPlan: 'pro' } } })
  renderExplore(`${SEARCHED}&tiers=EASY`)
  await screen.findByText('#1 Fix bug number 1')
  fireEvent.change(screen.getByLabelText('Preset name'), { target: { value: 'Easy Java' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save filters' }))
  expect(await screen.findByText(/doesn't include more saved presets/)).toBeInTheDocument()
})

test('Pro users save and apply presets', async () => {
  const api = mockApi({
    ...withResults,
    '/api/presets': { body: { presets: [{ name: 'Hard ones', query: 'tiers=HARD&sort=points' }], limit: 20 } },
    'POST /api/presets': (body) => ({ body: { presets: [{ name: 'Hard ones', query: 'tiers=HARD&sort=points' }, body], limit: 20 } }),
  })
  renderExplore(`${SEARCHED}&tiers=EASY`)
  fireEvent.click(await screen.findByRole('button', { name: 'Hard ones' }))
  await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('tiers=HARD&sort=points'))
  fireEvent.change(screen.getByLabelText('Preset name'), { target: { value: 'Mine' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save filters' }))
  await waitFor(() => {
    const call = api.mock.calls.find(([url, init]) => url === '/api/presets' && init?.method === 'POST')
    const body = JSON.parse(String(call![1]!.body))
    expect(body.name).toBe('Mine')
    expect(Object.fromEntries(new URLSearchParams(body.query))).toEqual({ tiers: 'HARD', sort: 'points' })
  })
})

test('respects the plan language limit in the picker', async () => {
  mockApi({ ...signedIn() })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Python' }))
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
  mockApi({ ...withResults, 'POST /api/search': { body: status({ stale: true }) } })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByText(/out of fresh searches for today/)).toBeInTheDocument()
})

test('shows a failed fetch', async () => {
  mockApi({ ...signedIn(), '/api/search/status*': { body: status({ status: 'FAILED', error: 'GitHub rate limit reached. Try again in about 5 minute(s).', hasResults: false, fetchedAt: null }) } })
  renderExplore(SEARCHED)
  expect(await screen.findByRole('alert')).toHaveTextContent(/rate limit/)
})

test('the level filter only offers levels you can see', async () => {
  mockApi({ ...withResults, '/api/me': { body: { ...meFixture, level: 3 } }, '/api/issues*': { body: feedResponse([feedIssue(1)], { userLevel: 3 }) } })
  renderExplore(SEARCHED)
  await screen.findByText('#1 Fix bug number 1')
  expect(screen.getByRole('checkbox', { name: 'L3' })).toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'L4 🔒' })).toBeInTheDocument()
  expect(screen.queryByRole('checkbox', { name: 'L2' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Easier levels (50% XP)' }))
  expect(await screen.findByRole('checkbox', { name: 'L2' })).toBeInTheDocument()
})
