import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Explore from './Explore'
import { feedIssue, feedResponse, meFixture, mockApi, renderWithProviders, signedIn } from '../test-utils'
import { levelsFixture } from '../test-fixtures'
import type { FeedPreview } from '../types/feed'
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
const preview = (step: string, funnel: Partial<FeedPreview['funnel']> = {}): FeedPreview => ({
  step,
  repos: 12,
  scan: { reposOnGitHub: 3400, reposSeen: 180, pushedWithinDays: 90 },
  funnel: { found: null, healthy: null, open: null, atLevel: null, ...funnel },
  minHealth: 30,
  samples: [{ id: 'r1', number: 9, title: 'Raw find nine', repo: 'acme/raw', language: 'Java', labels: ['bug'] }],
})
const DONE_PREVIEW = preview('done', { found: 40, open: 30, atLevel: 20, healthy: 2 })
const withResults = {
  ...signedIn(),
  '/api/search/status*': { body: status() },
  '/api/issues/preview*': { body: DONE_PREVIEW },
  '/api/issues*': { body: feed },
  '/api/presets': { body: { presets: [], limit: 0 } },
}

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
  expect(feedCalls(api)[0]).toContain('size=20')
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
  // The report stays where it was and folds into its header: no jump when the list arrives
  expect(screen.getByTestId('scan-complete')).toHaveTextContent('Scan complete')
  expect(screen.getByTestId('scan-complete')).toHaveTextContent('2 of 40 finds passed every check')
  expect(screen.getByText(/Finding your missions/).closest('[inert]')).not.toBeNull() // folded away, out of reach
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
  expect(await screen.findByTestId('no-missions')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /All filters/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Difficulty' })).not.toBeInTheDocument()
})

test('repo topics explain themselves and suggestions add in one click', async () => {
  mockApi({ ...signedIn() })
  renderExplore()
  await ready()
  expect(screen.getByText(/the tags a repo lists on GitHub/)).toBeInTheDocument()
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

test('a running scan shows the scan, the step track and a card for the step that is running', async () => {
  mockApi({ ...signedIn(), '/api/search/status*': { body: status({ status: 'RUNNING', step: 'issues', hasResults: false, fetchedAt: null }) }, '/api/issues/preview*': { body: preview('issues') } })
  renderExplore(SEARCHED)
  const scan = await screen.findByRole('status', { name: 'Scanning GitHub' })
  expect(scan).toHaveTextContent('This may take up to a minute…')
  expect(scan.querySelector('animateTransform')).not.toBeNull() // the scan beam
  expect(within(scan).getByRole('listitem', { current: 'step' })).toHaveTextContent('Issues')
  // The card: what the last step found, then how, and what's happening now
  await waitFor(() => expect(screen.getByTestId('step-heading')).toHaveTextContent('Found 12 repos matching your search'))
  expect(screen.getByTestId('step-detail')).toHaveTextContent('GitHub has 3,400+ matching repos. We read the 180 most-starred and kept 12, spread from small to big. Now collecting their open, unassigned issues…')
  expect(screen.getByTestId('step-card')).toHaveTextContent('Step 3 of 6 | Issues')
})

test('as checks finish the card moves on with the numbers; raw finds are only a glimpse: no list, nothing to click', async () => {
  const api = mockApi({
    ...withResults,
    '/api/search/status*': { body: status({ status: 'RUNNING', step: 'competition', hasResults: true }) },
    '/api/issues/preview*': { body: preview('competition', { found: 48 }) },
  })
  renderExplore(SEARCHED)
  await screen.findByRole('status', { name: 'Scanning GitHub' })
  await waitFor(() => expect(screen.getByTestId('step-heading')).toHaveTextContent('Health scored for 12 repos'))
  expect(screen.getByTestId('step-detail')).toHaveTextContent('You pick how healthy a repo must be with the results. Now checking who is on these issues already')
  // The raw find: inert, no links or buttons
  const raw = screen.getByLabelText('A raw find, not checked yet')
  expect(raw).toHaveAttribute('inert')
  expect(raw).toHaveTextContent('#9 Raw find nine')
  expect(raw.querySelectorAll('a, button')).toHaveLength(0)
  // No early results list, no counts that could later shrink
  expect(screen.queryByTestId('issue-card')).not.toBeInTheDocument()
  expect(screen.queryByTestId('result-count')).not.toBeInTheDocument()
  expect(feedCalls(api)).toHaveLength(0)
})

test('how fast the scan was shows quietly next to "Updated"', async () => {
  mockApi({ ...withResults, '/api/search/status*': { body: status({ durationMs: 24_300, counts: { repos: 38, issues: 212 } }) } })
  renderExplore(SEARCHED)
  const speed = await screen.findByTestId('scan-speed')
  expect(speed).toHaveTextContent('scanned in 24s')
  expect(speed.parentElement!.querySelector('[role=tooltip]')).toHaveTextContent('212 issues across 38 repos found, health-checked and sorted for you in 24 seconds')
})

test('repo health is a filter on the results only (not in the search panel), and never a new scan', async () => {
  const api = mockApi({ ...withResults, '/api/issues*': { body: { ...feed, lowHealthHidden: 3 } } })
  renderExplore(SEARCHED)
  await screen.findByText('#1 Fix bug number 1')
  expect(screen.getByTestId('funnel-summary')).toHaveTextContent('40 scouted, 2 passed every check')
  // Not part of the search panel any more: it only filters what the scan found
  const form = screen.getByRole('form', { name: 'Search GitHub' })
  expect(within(form).queryByRole('radiogroup', { name: 'Repo health' })).not.toBeInTheDocument()
  // In the results bar
  const picker = screen.getByRole('radiogroup', { name: 'Repo health' })
  expect(within(picker).getByRole('radio', { name: /Fair/ })).toHaveAttribute('aria-checked', 'true') // the default
  fireEvent.click(within(picker).getByRole('radio', { name: /Great/ }))
  await waitFor(() => expect(feedCalls(api).some((u) => u.includes('minHealth=80'))).toBe(true))
  expect(posts(api)).toHaveLength(0) // a view filter: never a new scan
  // After results: show what the floor hides
  expect(screen.getByTestId('low-health-hidden')).toHaveTextContent('3 hidden for low repo health')
  fireEvent.click(screen.getByRole('button', { name: 'Show them' }))
  await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('minHealth=0'))
})

test('coming back to a bare /explore reopens the last search', async () => {
  mockApi(withResults)
  const first = renderExplore(`${SEARCHED}&tiers=EASY`)
  await screen.findByText('#1 Fix bug number 1')
  first.unmount()
  renderExplore('/explore')
  expect(await screen.findByText('#1 Fix bug number 1')).toBeInTheDocument()
  expect(screen.getByTestId('url')).toHaveTextContent('?languages=Java&minStars=100&tiers=EASY')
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
  expect(within(order.parentElement!).getByRole('tooltip')).toHaveTextContent('Fewest stars at the top (low to high). Click for most stars first.')
  // One click flips it; the sort keeps its plain name
  fireEvent.click(order)
  await waitFor(() => expect(feedCalls(api).some((u) => u.includes('sort=stars') && u.includes('dir=desc'))).toBe(true))
  expect(screen.getByRole('button', { name: /^Order:/ })).toHaveTextContent('DESC')
  expect(screen.getByRole('button', { name: 'Sort by: Stars' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /^Order:/ }))
  await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('dir=asc'))
})

test('each search question says what the current pick means', async () => {
  mockApi({ ...signedIn(), '/api/config/levels': { body: levelsFixture } })
  renderExplore()
  await ready()
  expect(screen.getByTestId('says-languages')).toHaveTextContent('Looks for open, unassigned issues in Java repos.')
  expect(screen.getByTestId('says-size')).toHaveTextContent('Established projects with real users.')
  await waitFor(() => expect(screen.getByTestId('says-size')).toHaveTextContent('×1.5 XP from 5k★'))
  fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Minimum stars' })).getByRole('radio', { name: 'Any' }))
  expect(screen.getByTestId('says-size')).toHaveTextContent('Repos under 100★ pay ×0.5 XP.')
  fireEvent.click(screen.getByRole('button', { name: 'cli' }))
  expect(screen.getByTestId('says-topics')).toHaveTextContent('Only repos tagged cli.')
  expect(screen.queryByTestId('says-health')).not.toBeInTheDocument() // health lives with the results now
})

test('in All filters, repo health explains how it is scored (Repo HP)', async () => {
  mockApi({ ...withResults, '/api/config/levels': { body: levelsFixture } })
  renderExplore(SEARCHED)
  const drawer = await openFilters()
  await waitFor(() => expect(within(drawer).getByTestId('says-health')).toHaveTextContent('Hides stalled repos'))
  const bar = within(drawer).getByRole('group', { name: 'How repo health is scored' })
  expect(within(bar).getAllByRole('button')).toHaveLength(4)
  fireEvent.mouseEnter(screen.getByRole('button', { name: 'Recent commits: 30% of the score' }))
  expect(screen.getByTestId('says-health')).toHaveTextContent('Recent commits | 30%: full marks for a commit in the last 30 days, half up to 90 days')
  fireEvent.mouseLeave(screen.getByRole('button', { name: 'Recent commits: 30% of the score' }))
  fireEvent.focus(screen.getByRole('button', { name: 'Reply speed: 25% of the score' }))
  expect(screen.getByTestId('says-health')).toHaveTextContent('none after 14 days. No data yet counts as 30%.')
})

test('an empty result says which check left nothing, shows the trail, and what to change in the search panel', async () => {
  mockApi({
    ...withResults,
    '/api/issues/preview*': { body: preview('done', { found: 212, open: 128, atLevel: 0, healthy: 0 }) },
    '/api/issues*': { body: feedResponse([], { widenSuggestions: ['minStars', 'showEasier', 'languages'] }) },
  })
  renderExplore(SEARCHED)
  const empty = await screen.findByTestId('no-missions')
  await waitFor(() => expect(empty).toHaveTextContent('Nothing at L2 in this sector'))
  expect(empty).toHaveTextContent("128 free issues turned up, but they're above or below your level.")
  expect(screen.getByTestId('trail-found')).toHaveTextContent('212 found')
  expect(screen.getByTestId('trail-open')).toHaveTextContent('128 free')
  expect(screen.getByTestId('trail-atLevel')).toHaveTextContent('0 at L2')
  // Each block explains itself on hover or focus
  expect(within(screen.getByTestId('trail-healthy')).getByRole('tooltip', { hidden: true })).toHaveTextContent('What’s left after your Repo health filter, the one above the list.')
  expect(within(screen.getByTestId('trail-open')).getByRole('tooltip', { hidden: true })).toHaveTextContent('someone is assigned to or has a PR for')
  expect(within(screen.getByTestId('trail-atLevel')).getByRole('tooltip', { hidden: true })).toHaveTextContent('the issues that fit L2')
  const tips = screen.getByTestId('empty-tips')
  expect(tips).toHaveTextContent('01 Languages: add another language')
  expect(tips).toHaveTextContent('02 Repo size: pick a smaller size to reach more repos')
  expect(tips).toHaveTextContent('Then press Find missions to scan again.')
  expect(within(empty).queryAllByRole('button')).toHaveLength(0) // advice only
  expect(screen.queryByTestId('widen')).not.toBeInTheDocument() // no "only a few" strip on an empty list
})

test('with filters set, an empty list blames the filters and says the list updates at once', async () => {
  mockApi({ ...withResults, '/api/issues*': { body: feedResponse([], { widenSuggestions: ['showEasier', 'clearFilters'] }) } })
  renderExplore(`${SEARCHED}&tiers=HARD`)
  const empty = await screen.findByTestId('no-missions')
  await waitFor(() => expect(empty).toHaveTextContent('Your filters hide every mission'))
  expect(empty).toHaveTextContent('2 missions fit L2, but none match the filters you set.')
  expect(within(screen.getByTestId('trail-atLevel')).getByRole('tooltip', { hidden: true })).toHaveTextContent('the issues that fit L2')
  expect(screen.getByTestId('empty-tips')).toHaveTextContent('no new scan needed')
})

test('when every find was in a low-health repo, it points at the health setting', async () => {
  mockApi({ ...withResults, '/api/issues/preview*': { body: preview('done', { found: 40, open: 30, atLevel: 12, healthy: 0 }) }, '/api/issues*': { body: feedResponse([]) } })
  renderExplore(SEARCHED)
  await waitFor(() => expect(screen.getByTestId('no-missions')).toHaveTextContent('Every match is in a struggling repo'))
  expect(screen.getByTestId('empty-tips')).toHaveTextContent('Repo health: lower it, or pick Any, in the filters above the list')
})

test('work chips show only the kinds this search has; "Other" sits apart', async () => {
  const api = mockApi({
    ...withResults,
    '/api/issues*': { body: feedResponse([feedIssue(1)], { facets: { ...feed.facets, work: [{ value: 'bugs', count: 5 }, { value: 'ui', count: 2 }, { value: 'other', count: 3 }] } }) },
  })
  renderExplore(SEARCHED)
  const group = await screen.findByRole('group', { name: 'Kind of work' })
  expect(within(group).getByRole('button', { name: 'Bug fixes' })).toBeInTheDocument() // no count on the chip
  expect(within(group).getByRole('button', { name: /UI & design/ })).toBeInTheDocument()
  expect(within(group).queryByRole('button', { name: /Tests/ })).not.toBeInTheDocument() // none in this search
  const other = screen.getByTestId('work-other')
  expect(other).toHaveTextContent(/^Other$/)
  fireEvent.click(other)
  await waitFor(() => expect(feedCalls(api).some((u) => u.includes('work=other'))).toBe(true))
})
