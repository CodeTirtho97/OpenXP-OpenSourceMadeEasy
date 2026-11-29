import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Admin from './Admin'
import { adminUserFixture, mockApi, renderWithProviders } from '../test-utils'
import type { ControlData, DayReport } from '../types/admin'

afterEach(() => vi.unstubAllGlobals())

const users = [
  adminUserFixture({ githubId: 999, login: 'the-admin', plan: 'admin' }),
  adminUserFixture({ githubId: 101, login: 'alice', merges: 3, totalPoints: 140 }),
  adminUserFixture({ githubId: 202, login: 'bob', plan: 'pro', storedPlan: 'pro', planExpiresAt: '2027-01-31T23:59:59Z', githubAccessOk: false }),
]

const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10)
const report = (d: string, over: Partial<DayReport> = {}): DayReport => ({
  day: d,
  players: 3,
  newPlayers: 0,
  activePlayers: 2,
  searches: 4,
  searchesFailed: 0,
  prSyncs: 0,
  claims: 1,
  merges: 1,
  xpAwarded: 40,
  errorCount: 0,
  restarts: 0,
  downtimeMinutes: 0,
  ...over,
})

const control = (over: Partial<ControlData> = {}): ControlData => ({
  generatedAt: new Date().toISOString(),
  cached: false,
  overall: 'warn',
  checks: [
    { id: 'server', name: 'API server', status: 'ok', headline: 'Up 2.0 h', note: 'Answering requests.', facts: [{ label: 'Version', value: 'v1.0.0' }] },
    { id: 'database', name: 'Database', status: 'ok', headline: '12.0 MB of 512 MB', note: 'Connected', facts: [] },
    { id: 'stability', name: 'Errors and downtime', status: 'warn', headline: '1 error(s), 0 min down (24 h)', note: 'See Incidents below.', facts: [] },
  ],
  today: report(day(0), { activePlayers: 5, errorCount: 1 }),
  history: [report(day(1), { activePlayers: 3, downtimeMinutes: 12 }), report(day(3))],
  incidents: [
    { id: 'e1', kind: 'error', at: new Date().toISOString(), message: 'Cannot read properties of undefined', source: 'GET /api/feed', detail: 'at feed.ts:10 | at app.ts:5', durationMs: null, from: null },
    { id: 'e2', kind: 'downtime', at: new Date().toISOString(), message: 'The server was not running', source: null, detail: null, durationMs: 3_600_000, from: new Date(Date.now() - 3_600_000).toISOString() },
    { id: 'e3', kind: 'start', at: new Date().toISOString(), message: 'Server started (v1.0.0)', source: null, detail: null, durationMs: null, from: null },
  ],
  players: { total: 3, active7d: 2, new7d: 1, byLevel: [{ level: 1, name: 'Rookie', count: 2 }, { level: 2, name: 'Explorer', count: 1 }], byPlan: { free: 1, pro: 1, admin: 1 } },
  ...over,
})

const storage = { usedMb: 12, freeTierMb: 512, pct: 2, searches: 3, repos: 10, issues: 40, trackedIssues: 2, incidents: 3, runningSearches: 0 }
const routes = (c: ControlData = control()) => ({ '/api/admin/users': { body: { users } }, '/api/admin/control': { body: c }, '/api/admin/storage': { body: storage } })

test('the status banner sums up the checks and links to what needs attention', async () => {
  mockApi(routes())
  renderWithProviders(<Admin />)
  expect(await screen.findByText('Something needs attention')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Errors and downtime: 1 error/ })).toBeInTheDocument()
  expect(within(screen.getByTestId('check-server')).getByText('Operational')).toBeInTheDocument()
  expect(within(screen.getByTestId('check-stability')).getByText('Needs attention')).toBeInTheDocument()
})

test('all clear reads as operational', async () => {
  mockApi(routes(control({ overall: 'ok', checks: [{ id: 'server', name: 'API server', status: 'ok', headline: 'Up', note: '', facts: [] }] })))
  renderWithProviders(<Admin />)
  expect(await screen.findByText('All systems operational')).toBeInTheDocument()
})

test('today so far is compared with yesterday, and bad news reads as bad', async () => {
  mockApi(routes())
  renderWithProviders(<Admin />)
  const active = await screen.findByTestId('today-activePlayers')
  expect(active).toHaveTextContent('5')
  expect(active).toHaveTextContent('2 vs yesterday')
  expect(within(screen.getByTestId('today-errorCount')).getByText('1 vs yesterday')).toHaveClass('text-danger')
})

test('the daily log lists finished days and marks days without a report', async () => {
  mockApi(routes())
  renderWithProviders(<Admin />)
  const rows = await screen.findAllByTestId('log-row')
  expect(rows).toHaveLength(3) // yesterday, the missing day, 3 days ago
  expect(within(rows[0]).getByText('12')).toHaveClass('text-danger') // downtime minutes
  expect(within(rows[1]).getByText(/No report/)).toBeInTheDocument()
})

test('incidents show problems first, can be filtered, and errors open to their detail', async () => {
  mockApi(routes())
  renderWithProviders(<Admin />)
  expect(await screen.findByText('Cannot read properties of undefined')).toBeInTheDocument()
  expect(screen.getByText('1 h')).toBeInTheDocument() // downtime duration
  expect(screen.queryByText('Server started (v1.0.0)')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Restarts/ }))
  expect(screen.getByText('Server started (v1.0.0)')).toBeInTheDocument()
  expect(screen.queryByText('Cannot read properties of undefined')).not.toBeInTheDocument()
})

test('Refresh asks the server for fresh data and says when it was too soon', async () => {
  const api = mockApi({ ...routes(), '/api/admin/control?fresh=1': { body: control({ cached: true }) } })
  renderWithProviders(<Admin />)
  fireEvent.click(await screen.findByRole('button', { name: 'Refresh' }))
  await waitFor(() => expect(api.mock.calls.some(([u]) => u === '/api/admin/control?fresh=1')).toBe(true))
  expect(await screen.findByText(/Checked seconds ago/)).toBeInTheDocument()
})

test('lists players with plan, level, merges and who must sign in again', async () => {
  mockApi(routes())
  renderWithProviders(<Admin />)
  const row = (await screen.findByText('bob')).closest('tr')!
  expect(within(row).getByText('Pro', { selector: 'span' })).toBeInTheDocument()
  expect(within(row).getByText(/until/)).toBeInTheDocument()
  expect(within(row).getByText('re-sign-in')).toBeInTheDocument()
  expect(within(screen.getByText('alice').closest('tr')!).getByText('3')).toBeInTheDocument()
  expect(screen.getByText(/set in ADMIN_GITHUB_IDS/)).toBeInTheDocument()
})

test('players can be searched', async () => {
  mockApi(routes())
  renderWithProviders(<Admin />)
  await screen.findByText('bob')
  fireEvent.change(screen.getByPlaceholderText('Search by login'), { target: { value: 'ali' } })
  expect(screen.getByText('alice')).toBeInTheDocument()
  expect(screen.queryByText('bob')).not.toBeInTheDocument()
})

test('grants Pro with an expiry date', async () => {
  const api = mockApi({ ...routes(), 'POST /api/admin/users/101/plan': { body: { plan: 'pro' } } })
  renderWithProviders(<Admin />)
  fireEvent.change(await screen.findByLabelText('Plan for alice'), { target: { value: 'pro' } })
  fireEvent.change(screen.getByLabelText('Pro expiry for alice'), { target: { value: '2027-03-01' } })
  const row = screen.getByText('alice').closest('tr')!
  fireEvent.click(within(row).getByRole('button', { name: 'Save' }))
  await waitFor(() => {
    const call = api.mock.calls.find(([url]) => url === '/api/admin/users/101/plan')
    expect(JSON.parse(String(call![1]!.body))).toEqual({ plan: 'pro', expiresAt: '2027-03-01T23:59:59.000Z' })
  })
})

test('removing Pro sends no expiry', async () => {
  const api = mockApi({ ...routes(), 'POST /api/admin/users/202/plan': { body: { plan: 'free' } } })
  renderWithProviders(<Admin />)
  fireEvent.change(await screen.findByLabelText('Plan for bob'), { target: { value: 'free' } })
  fireEvent.click(within(screen.getByText('bob').closest('tr')!).getByRole('button', { name: 'Save' }))
  await waitFor(() => {
    const call = api.mock.calls.find(([url]) => url === '/api/admin/users/202/plan')
    expect(JSON.parse(String(call![1]!.body))).toEqual({ plan: 'free', expiresAt: null })
  })
})

test('many problems: the two worst show in the banner, the rest are counted and named in "+N more"', async () => {
  const check = (id: string, name: string, status: 'warn' | 'down') => ({ id, name, status, headline: `${name} is ${status}`, note: '', facts: [] })
  mockApi(
    routes(
      control({
        overall: 'down',
        checks: [check('a', 'Searches', 'warn'), check('b', 'GitHub API', 'down'), check('c', 'PR sync', 'warn'), check('d', 'Database', 'down'), check('e', 'Config', 'warn')],
      }),
    ),
  )
  renderWithProviders(<Admin />)
  const strip = await screen.findByRole('list', { name: 'Checks that need a look' })
  const links = within(strip).getAllByRole('link')
  expect(links).toHaveLength(3)
  expect(links[0]).toHaveTextContent('GitHub API: GitHub API is down') // down before needs attention
  expect(links[1]).toHaveTextContent('Database: Database is down')
  expect(links[2]).toHaveTextContent('+3 more')
  expect(links[2]).toHaveAccessibleName('3 more checks need a look: Searches, PR sync, Config. Show all checks')
})
