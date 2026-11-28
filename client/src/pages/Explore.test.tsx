import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Explore from './Explore'
import { feedIssue, feedResponse, meFixture, mockApi, renderWithProviders, signedIn } from '../test-utils'
import type { SearchStatus } from '../types/search'
import { POPULAR_LANGUAGES } from '../utils/stack'

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

const KEY = 'lang=java|minStars=100|topics='
const status = (over: Partial<SearchStatus> = {}): SearchStatus => ({ searchKey: KEY, status: 'DONE', fetchedAt: '2026-11-27T10:00:00Z', error: null, hasResults: true, ...over })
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
/** Opens the "All filters" panel (waits for the results bar first). */
async function openFilters() {
  fireEvent.click(await screen.findByRole('button', { name: /All filters/ }))
  return screen.findByRole('dialog', { name: 'All filters' })
}
const posts = (api: ReturnType<typeof mockApi>) => api.mock.calls.filter(([url, init]) => url === '/api/search' && init?.method === 'POST').map(([, init]) => JSON.parse(String(init!.body)))
const feedCalls = (api: ReturnType<typeof mockApi>) => api.mock.calls.map(([url]) => String(url)).filter((u) => u.startsWith('/api/issues?'))
const withResults = { ...signedIn(), '/api/search/status*': { body: status() }, '/api/issues*': { body: feed }, '/api/presets': { body: { presets: [], limit: 0 } } }

test('starts from the preferred languages and searches; cached results show right away', async () => {
  const api = mockApi({ ...withResults, 'POST /api/search': { body: status() } })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Find missions' }))
  expect(await screen.findByText('#1 Fix bug number 1')).toBeInTheDocument()
  expect(posts(api)[0]).toEqual({ languages: ['Java'], minStars: 100, topics: [], force: false })
  expect(screen.getByTestId('url')).toHaveTextContent('?languages=Java&minStars=100')
  expect(screen.getAllByTestId('signals')[1]).toHaveTextContent('2 people asked') // issue 2 has two people asking
  expect(screen.getByTestId('result-count')).toHaveTextContent('2 missions at L2')
  expect(screen.getByTestId('showing')).toHaveTextContent('Showing 1–2 of 2 issues')
  expect(feedCalls(api)[0]).toContain('size=30')
}, 10000) // first test in the file: also pays for loading the page's modules

test('shows progress while GitHub is fetched, then the results', async () => {
  let polls = 0
  mockApi({
    ...withResults,
    'POST /api/search': { body: status({ status: 'PENDING', step: 'queued', hasResults: false, fetchedAt: null }) },
    '/api/search/status*': () => ({ body: ++polls < 2 ? status({ status: 'RUNNING', step: 'issues', hasResults: false, fetchedAt: null, counts: { repos: 12, issues: 48 } }) : status() }),
  })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Find missions' }))
  const scan = await screen.findByRole('status', { name: 'Scanning GitHub' })
  expect(scan).toHaveTextContent(/Finding your missions/)
  expect(await screen.findByText('#2 Fix bug number 2', undefined, { timeout: 5000 })).toBeInTheDocument()
  expect(screen.queryByText(/Finding your missions/)).not.toBeInTheDocument()
}, 8000)

test('a bookmarked search with filters loads its results without starting a fetch', async () => {
  const api = mockApi(withResults)
  renderExplore(`${SEARCHED}&tiers=EASY&sort=newest`)
  expect(await screen.findByText('#1 Fix bug number 1')).toBeInTheDocument()
  expect(posts(api)).toHaveLength(0)
  expect(feedCalls(api)[0]).toContain('tiers=EASY')
  expect(feedCalls(api)[0]).toContain('sort=newest')
  expect(within(screen.getByRole('group', { name: 'Difficulty' })).getByRole('button', { name: 'Easy' })).toHaveAttribute('aria-pressed', 'true')
})

test('changing filters and sort re-queries the feed only (no GitHub search) and updates the URL', async () => {
  const api = mockApi(withResults)
  renderExplore(SEARCHED)
  await screen.findByText('#1 Fix bug number 1')
  fireEvent.click(within(screen.getByRole('group', { name: 'Difficulty' })).getByRole('button', { name: 'Hard' })) // in the results bar
  await waitFor(() => expect(feedCalls(api).some((u) => u.includes('tiers=HARD'))).toBe(true))
  fireEvent.click(screen.getByRole('button', { name: /^Sort by/ }))
  fireEvent.click(screen.getByRole('menuitemradio', { name: /^XP/ }))
  await openFilters()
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
  await openFilters()
  fireEvent.click(screen.getByRole('button', { name: 'Clear all filters' }))
  await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('?languages=Java&minStars=100'))
})

test('offers ways to widen a short list', async () => {
  const api = mockApi({
    ...withResults,
    '/api/issues*': { body: feedResponse([feedIssue(1)], { widenSuggestions: ['showEasier', 'minStars', 'languages'] }) },
    'POST /api/search': { body: status() },
  })
  renderExplore(`${SEARCHED}&tiers=EASY`)
  const strip = await screen.findByTestId('widen')
  expect(within(strip).getAllByRole('button')).toHaveLength(2) // at most two, on one line
  expect(within(strip).queryByRole('button', { name: /another language/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Include easier levels (50% XP)' }))
  await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('showEasier=true'))
  fireEvent.click(screen.getByRole('button', { name: 'Search smaller repos too' }))
  await waitFor(() => expect(posts(api)[0]).toMatchObject({ minStars: 10 }))
})

test('remembers recent filter combinations in this browser', async () => {
  mockApi(withResults)
  renderExplore(`${SEARCHED}&tiers=EASY`)
  await screen.findByText('#1 Fix bug number 1')
  await openFilters()
  await waitFor(() => expect(JSON.parse(localStorage.getItem('openxp.recentFilters') ?? '[]')).toEqual(['tiers=EASY']))
  expect(within(screen.getByRole('region', { name: 'Saved filters' })).getByRole('button', { name: /^Easy/ })).toHaveTextContent('in use')
})

test('on the Free plan, presets show as a Pro feature instead of a form that fails', async () => {
  mockApi(withResults) // presets limit 0 = Free
  renderExplore(`${SEARCHED}&tiers=EASY`)
  await screen.findByText('#1 Fix bug number 1')
  await openFilters()
  expect(await screen.findByText(/Save filter combos under a name/)).toBeInTheDocument()
  expect(screen.queryByLabelText('Preset name')).not.toBeInTheDocument()
})

test('30 issues a page, with a "showing" count and page buttons', async () => {
  const many = feedResponse(
    Array.from({ length: 30 }, (_, i) => feedIssue(i + 1)),
    { total: 100, size: 30 },
  )
  mockApi({ ...withResults, '/api/issues*': { body: many } })
  renderExplore(SEARCHED)
  await screen.findByText('#1 Fix bug number 1')
  expect(screen.getAllByTestId('issue-card')).toHaveLength(30)
  expect(screen.getByTestId('showing')).toHaveTextContent('Showing 1–30 of 100 issues')
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Page 4' }))
  await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('page=4'))
})

test('active filters show as chips, each removable', async () => {
  mockApi(withResults)
  renderExplore(`${SEARCHED}&tiers=EASY&labels=bug`)
  await screen.findByText('#1 Fix bug number 1')
  fireEvent.click(screen.getByRole('button', { name: 'Remove filter label: bug' }))
  await waitFor(() => expect(screen.getByTestId('url').textContent).not.toContain('labels=bug'))
  expect(screen.getByTestId('url')).toHaveTextContent('tiers=EASY')
})

test('with every claim slot in use, Claim is off on every card', async () => {
  mockApi({ ...withResults, '/api/claims': { body: { claims: [], active: 5, limit: 5 } } })
  renderExplore(SEARCHED)
  await screen.findByText('#1 Fix bug number 1')
  await waitFor(() => screen.getAllByRole('button', { name: 'Claim' }).forEach((b) => expect(b).toBeDisabled()))
})

test('Pro users save and apply presets', async () => {
  const api = mockApi({
    ...withResults,
    '/api/presets': { body: { presets: [{ name: 'Hard ones', query: 'tiers=HARD&sort=points' }], limit: 20 } },
    'POST /api/presets': (body) => ({ body: { presets: [{ name: 'Hard ones', query: 'tiers=HARD&sort=points' }, body], limit: 20 } }),
  })
  renderExplore(`${SEARCHED}&tiers=EASY`)
  await openFilters()
  fireEvent.click(await screen.findByRole('button', { name: 'Apply preset Hard ones' }))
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
  fireEvent.click(screen.getByRole('button', { name: 'Find missions' }))
  expect(await screen.findByText(/used all of today's fresh GitHub searches/)).toBeInTheDocument()
})

test('says when it shows older shared results because the quota is used up', async () => {
  mockApi({ ...withResults, 'POST /api/search': { body: status({ stale: true }) } })
  renderExplore()
  await ready()
  fireEvent.click(screen.getByRole('button', { name: 'Find missions' }))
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
  await openFilters()
  expect(screen.getByRole('checkbox', { name: 'L3' })).toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'L4 (preview, unlocks with XP)' })).toBeInTheDocument()
  expect(screen.queryByRole('checkbox', { name: 'L2' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Easier levels (50% XP)' }))
  expect(await screen.findByRole('checkbox', { name: 'L2' })).toBeInTheDocument()
})

test('filters sit on the results and apply at once; scan settings only change the list after Find missions', async () => {
  const api = mockApi({ ...withResults, 'POST /api/search': { body: status() } })
  renderExplore(SEARCHED)
  await screen.findByText('#1 Fix bug number 1')
  fireEvent.click(within(screen.getByRole('group', { name: 'Difficulty' })).getByRole('button', { name: 'Easy' }))
  fireEvent.click(within(screen.getByRole('group', { name: 'Kind of work' })).getByRole('button', { name: 'Bug fixes' }))
  await waitFor(() => expect(feedCalls(api).some((u) => u.includes('tiers=EASY') && u.includes('work=bugs'))).toBe(true))
  expect(posts(api)).toHaveLength(0) // filters never scan
  expect(screen.queryByTestId('search-changed')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('radio', { name: '1k+' }))
  expect(screen.getByTestId('search-changed')).toHaveTextContent('Press Find missions to update the list')
  expect(posts(api)).toHaveLength(0) // not until the button
  fireEvent.click(screen.getByRole('button', { name: 'Find missions' }))
  await waitFor(() => expect(posts(api)[0]).toMatchObject({ languages: ['Java'], minStars: 1000 }))
  expect(screen.getByTestId('url')).toHaveTextContent('tiers=EASY') // filters survive the new scan
})

test('no filter bar when a search has nothing to filter', async () => {
  mockApi({ ...withResults, '/api/issues*': { body: feedResponse([]) } })
  renderExplore(SEARCHED)
  expect(await screen.findByText(/No open issues at your level in this search yet/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /All filters/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Difficulty' })).not.toBeInTheDocument()
})

test('repo topics explain themselves and suggestions add in one click', async () => {
  mockApi({ ...signedIn() })
  renderExplore()
  await ready()
  expect(screen.getByText(/The tags a project lists on its GitHub page/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'cli' }))
  expect(screen.getByRole('button', { name: 'Remove topic cli' })).toBeInTheDocument()
})

test('the pass says what a scan costs: free when fresh, else one of the day’s scans', async () => {
  mockApi({ ...signedIn(), '/api/search/status*': { body: status({ status: 'NONE', hasResults: false, fetchedAt: null, free: false }) } })
  renderExplore()
  await ready()
  await waitFor(() => expect(screen.getByTestId('cost')).toHaveTextContent('Uses 1 scan | 7 of 10 left today'))
})

test('a freshly scanned search is marked free', async () => {
  mockApi({ ...signedIn(), '/api/search/status*': { body: status({ free: true }) } })
  renderExplore()
  await ready()
  expect(await screen.findByText(/someone scanned this recently/)).toBeInTheDocument()
})

test('the hero shows today\u2019s limits as gauges, with Pro values on Free', async () => {
  mockApi({ ...signedIn(), '/api/claims': { body: { claims: [], active: 2, limit: 5 } }, '/api/presets': { body: { presets: [], limit: 0 } } })
  renderExplore()
  const limits = await screen.findByRole('region', { name: 'Your plan limits' })
  expect(within(limits).getByRole('listitem', { name: 'Scans: 7 of 10 left today' })).toBeInTheDocument()
  expect(await within(limits).findByRole('listitem', { name: 'Claims: 3 of 5 slots free' })).toBeInTheDocument()
  expect(within(limits).getByRole('listitem', { name: /Presets: .* Pro only/ })).toBeInTheDocument()
  expect(within(limits).getByRole('link', { name: /Compare plans/ })).toHaveAttribute('href', '/plans')
})

test('kind of work reaches the feed and shows as a removable chip', async () => {
  const api = mockApi(withResults)
  renderExplore(`${SEARCHED}&work=docs`)
  await screen.findByText('#1 Fix bug number 1')
  expect(feedCalls(api)[0]).toContain('work=docs')
  fireEvent.click(screen.getByRole('button', { name: 'Remove filter Docs' }))
  await waitFor(() => expect(screen.getByTestId('url').textContent).not.toContain('work='))
})

test('languages match Settings: the same 12 in the same order, plus ones added in Settings; new picks save back', async () => {
  const api = mockApi({ ...signedIn({ ...meFixture, preferredLangs: ['Java', 'Elixir'] }), 'PATCH /api/me': (body) => ({ body: { ...meFixture, ...(body as object) } }) })
  renderExplore()
  await ready()
  const chips = within(screen.getByRole('group', { name: /^Languages/ }))
    .getAllByRole('button')
    .map((b) => b.getAttribute('aria-label') ?? b.textContent)
  expect(chips).toEqual([...POPULAR_LANGUAGES, 'Elixir']) // the Settings list, then the language added in Settings
  expect(screen.queryByRole('button', { name: 'Haskell' })).not.toBeInTheDocument() // nothing beyond that
  expect(screen.queryByRole('button', { name: /more$/ })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Elixir' })).toHaveAttribute('aria-pressed', 'true') // preselected from Settings
  fireEvent.click(screen.getByRole('button', { name: 'Elixir' }))
  fireEvent.click(screen.getByRole('button', { name: 'Go' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Save Go to my languages' }))
  await waitFor(() => {
    const call = api.mock.calls.find(([url, init]) => url === '/api/me' && init?.method === 'PATCH')
    expect(JSON.parse(String(call![1]!.body))).toEqual({ preferredLangs: ['Java', 'Elixir', 'Go'] })
  })
})

test('before any search, the page points to the search panel (text only, no extra buttons)', async () => {
  mockApi({ ...signedIn() })
  renderExplore()
  const empty = await screen.findByRole('region', { name: 'Your mission board is waiting' })
  expect(empty).toHaveTextContent('We scan GitHub and line up the open issues that fit your level.')
  expect(within(empty).queryAllByRole('button')).toHaveLength(0)
  expect(within(empty).queryAllByRole('link')).toHaveLength(0)
})

test('a running scan shows its stage and what it has found so far', async () => {
  mockApi({ ...signedIn(), '/api/search/status*': { body: status({ status: 'RUNNING', step: 'issues', hasResults: false, fetchedAt: null, counts: { repos: 12, issues: 48 } }) } })
  renderExplore(SEARCHED)
  const scan = await screen.findByRole('status', { name: 'Scanning GitHub' })
  expect(scan).toHaveTextContent(/Collecting open, unassigned issues/)
  expect(scan).toHaveTextContent('12 repos | 48 issues so far')
  expect(within(scan).getByRole('listitem', { current: 'step' })).toHaveTextContent('Issues')
})

test('once early results are showing, the scan keeps only its progress bar (no animation)', async () => {
  mockApi({ ...withResults, '/api/search/status*': { body: status({ status: 'RUNNING', step: 'details', hasResults: true }) } })
  renderExplore(SEARCHED)
  const scan = await screen.findByRole('status', { name: 'Scanning GitHub' })
  expect(scan.querySelector('animateTransform')).toBeNull() // the sweeping beam is gone
  expect(scan).toHaveTextContent(/Step 4 of 6/)
  expect(within(scan).getByRole('listitem', { current: 'step' })).toHaveTextContent('Health')
})

test('the sort menu picks what to sort by (ascending first); one button flips ASC and DESC', async () => {
  const api = mockApi(withResults)
  renderExplore(SEARCHED)
  await screen.findByText('#1 Fix bug number 1')
  expect(screen.getByRole('button', { name: 'Sort by: Best match' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Order:/ })).not.toBeInTheDocument() // best match is always best-first
  fireEvent.click(screen.getByRole('button', { name: /^Sort by/ }))
  expect(screen.getByRole('menuitemradio', { name: /^Best match/ })).toHaveAttribute('aria-checked', 'true')
  fireEvent.click(screen.getByRole('menuitemradio', { name: /^Stars/ }))
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  // Picking a sort starts ascending
  await waitFor(() => expect(feedCalls(api).some((u) => u.includes('sort=stars') && u.includes('dir=asc'))).toBe(true))
  const order = screen.getByRole('button', { name: /^Order:/ })
  expect(order).toHaveTextContent('ASC')
  expect(order).toHaveAccessibleName('Order: low to high, Fewest stars first. Switch to Most stars first')
  expect(screen.getByRole('tooltip')).toHaveTextContent('Fewest stars at the top (low to high). Click for most stars first.')
  // One click flips it; the sort keeps its plain name
  fireEvent.click(order)
  await waitFor(() => expect(feedCalls(api).some((u) => u.includes('sort=stars') && u.includes('dir=desc'))).toBe(true))
  expect(screen.getByRole('button', { name: /^Order:/ })).toHaveTextContent('DESC')
  expect(screen.getByRole('button', { name: 'Sort by: Stars' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /^Order:/ }))
  await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('dir=asc'))
})
