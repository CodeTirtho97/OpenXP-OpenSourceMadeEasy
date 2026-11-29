import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Settings from './Settings'
import { meFixture, mockApi, planFixture, renderWithProviders, signedIn } from '../test-utils'
import type { Me } from '../types/user'

// The page renders eight sections; on a busy machine (whole suite in parallel) the first render alone can take seconds
vi.setConfig({ testTimeout: 15_000 })

beforeEach(() => {
  localStorage.clear()
  document.documentElement.className = 'dark'
})
afterEach(() => vi.unstubAllGlobals())

const bodyOf = (api: ReturnType<typeof mockApi>, method: string, url = '/api/me') => {
  const calls = api.mock.calls.filter(([u, init]) => u === url && init?.method === method)
  const last = calls.at(-1)
  return last ? JSON.parse(String(last[1]!.body)) : undefined
}

const routes = (me: Me = meFixture, extra = {}) => ({
  ...signedIn(me),
  'PATCH /api/me': (body: unknown) => ({ body: { ...me, ...(body as object) } }),
  '/api/me/sessions': { body: { others: 1 } },
  '/api/presets': { body: { presets: [{ name: 'Easy TS', query: 'tiers=EASY' }], limit: 5 } },
  '/api/config/plans': { body: { free: planFixture.limits, pro: { ...planFixture.limits, freshFetchesPerDay: 50, maxSavedPresets: 10, gsocRefreshesPerDay: 1 }, requestEmail: null } },
  ...extra,
})

test('languages save on their own a moment after a change', async () => {
  const api = mockApi(routes())
  renderWithProviders(<Settings />)
  fireEvent.click(await screen.findByRole('button', { name: 'Python' }))
  fireEvent.click(screen.getByRole('button', { name: 'Remove Java' }))
  fireEvent.change(screen.getByLabelText('Other language'), { target: { value: 'Elixir' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  await waitFor(() => expect(bodyOf(api, 'PATCH')).toEqual({ preferredLangs: ['Python', 'Elixir'], preferredTech: [], preferredWork: [] }))
  expect(await screen.findByText('Saved')).toBeInTheDocument()
})

test('frameworks/tools and kinds of work save with the languages', async () => {
  const api = mockApi(routes())
  renderWithProviders(<Settings />)
  fireEvent.click(await screen.findByRole('button', { name: 'React' }))
  fireEvent.click(screen.getByRole('button', { name: 'Docker' }))
  fireEvent.click(screen.getByRole('button', { name: /^Docs/ }))
  await waitFor(() => expect(bodyOf(api, 'PATCH')).toEqual({ preferredLangs: ['Java'], preferredTech: ['react', 'Dockerfile'], preferredWork: ['docs'] }))
  expect(screen.getByRole('button', { name: 'React' })).toHaveAttribute('aria-pressed', 'true')
})

test('the weekly goal saves from a preset or the stepper, with a preview', async () => {
  const api = mockApi(routes())
  renderWithProviders(<Settings />)
  fireEvent.click(await screen.findByRole('radio', { name: /Steady/ }))
  await waitFor(() => expect(bodyOf(api, 'PATCH')).toEqual({ weeklyGoal: 3 }))
  fireEvent.click(screen.getByRole('button', { name: 'One more' }))
  expect(screen.getByLabelText('Weekly goal (merged PRs per week)')).toHaveValue(4)
  await waitFor(() => expect(bodyOf(api, 'PATCH')).toEqual({ weeklyGoal: 4 }))
})

test('each section has a "?" that explains what it changes', async () => {
  mockApi(routes())
  renderWithProviders(<Settings />)
  fireEvent.click(await screen.findByRole('button', { name: 'What does Weekly quest do?' }))
  expect(screen.getByRole('note')).toHaveTextContent(/never changes your XP/)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('note')).not.toBeInTheDocument()
})

test('theme and calmer animations apply straight away and are kept on this device', async () => {
  mockApi(routes())
  renderWithProviders(<Settings />)
  fireEvent.click(await screen.findByRole('radio', { name: /^Light/ }))
  expect(document.documentElement).not.toHaveClass('dark')
  expect(localStorage.getItem('openxp-theme')).toBe('light')
  fireEvent.click(screen.getByRole('radio', { name: /Match my system/ }))
  expect(localStorage.getItem('openxp-theme')).toBe('system')
  fireEvent.click(screen.getByRole('checkbox', { name: /Calmer animations/ }))
  expect(document.documentElement).toHaveClass('calm')
  expect(localStorage.getItem('openxp-motion')).toBe('calm')
})

test('shows today’s usage, the other limits and resume formats', async () => {
  mockApi(routes())
  renderWithProviders(<Settings />)
  expect(await screen.findByRole('progressbar', { name: 'Fresh GitHub searches left today' })).toHaveAttribute('aria-valuenow', '70')
  expect(screen.getByText('3 used today')).toBeInTheDocument()
  expect(screen.getByText('Markdown, LaTeX')).toBeInTheDocument()
})

test('Free players see what Pro adds, limit by limit, with a way to the Plans page', async () => {
  mockApi(routes())
  renderWithProviders(<Settings />)
  expect(await screen.findByRole('heading', { name: 'What Pro adds for you' })).toBeInTheDocument()
  const box = within(screen.getByTestId('pro-upsell'))
  const row = box.getByText('Fresh searches a day').closest('li')!
  expect(row).toHaveTextContent('10')
  expect(row).toHaveTextContent('50')
  expect(box.getByText('Saved filters').closest('li')).toHaveTextContent('none')
  expect(box.queryByText('GSoC meter refreshes')).not.toBeInTheDocument() // same on both plans
  expect(screen.getByRole('link', { name: 'See everything Pro includes' })).toHaveAttribute('href', '/plans')
})

test('saved filters can be opened or deleted, and everything can be downloaded', async () => {
  const api = mockApi(routes(meFixture, { 'DELETE /api/presets/Easy%20TS': { body: { presets: [], limit: 5 } } }))
  renderWithProviders(<Settings />)
  expect(await screen.findByRole('link', { name: 'Easy TS' })).toHaveAttribute('href', '/explore?tiers=EASY')
  fireEvent.click(screen.getByRole('button', { name: 'Delete saved filter Easy TS' }))
  await waitFor(() => expect(api.mock.calls.some(([u, i]) => u === '/api/presets/Easy%20TS' && i?.method === 'DELETE')).toBe(true))
  expect(await screen.findByText(/None yet/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Download all my data/ })).toHaveAttribute('href', '/api/me/export')
})

test('signs out other devices after a confirm', async () => {
  const api = mockApi(routes(meFixture, { 'DELETE /api/me/sessions/others': { body: { ended: 1 } } }))
  renderWithProviders(<Settings />)
  expect(await screen.findByText(/1 other device or browser/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Sign out on other devices' }))
  fireEvent.click(screen.getByRole('button', { name: 'Yes, sign them out' }))
  expect(await screen.findByText('Done: 1 session ended.')).toBeInTheDocument()
  expect(api.mock.calls.some(([u, i]) => u === '/api/me/sessions/others' && i?.method === 'DELETE')).toBe(true)
})

test('a hidden tutorial can be brought back', async () => {
  const me = { ...meFixture, onboarding: { languages: true, searched: false, claimed: false, done: false, dismissed: true } }
  const api = mockApi(routes(me))
  renderWithProviders(<Settings />)
  fireEvent.click(await screen.findByRole('button', { name: 'Show the tutorial again' }))
  await waitFor(() => expect(bodyOf(api, 'PATCH')).toEqual({ onboardingDismissed: false }))
})

test('deleting needs the login typed exactly, then a 2-second press and hold', async () => {
  const api = mockApi(routes(meFixture, { 'DELETE /api/me': { body: { ok: true } } }))
  renderWithProviders(<Settings />)
  const button = await screen.findByRole('button', { name: 'Delete my account' })
  expect(button).toBeDisabled()
  const input = screen.getByLabelText(/to confirm/)
  fireEvent.change(input, { target: { value: 'Alice' } })
  expect(button).toBeDisabled() // case-sensitive
  fireEvent.change(input, { target: { value: 'alice' } })
  expect(button).toBeEnabled()

  vi.useFakeTimers()
  try {
    // Letting go early cancels
    fireEvent.pointerDown(button)
    act(() => vi.advanceTimersByTime(1000))
    fireEvent.pointerUp(button)
    act(() => vi.advanceTimersByTime(2000))
    expect(bodyOf(api, 'DELETE')).toBeUndefined()
    // A phone gesture that cancels the pointer (long-press menu, scroll) cancels too: there's no pointerup then
    fireEvent.pointerDown(button)
    act(() => vi.advanceTimersByTime(1000))
    fireEvent.pointerCancel(button)
    act(() => vi.advanceTimersByTime(2000))
    expect(bodyOf(api, 'DELETE')).toBeUndefined()
    expect(button).toHaveAccessibleName('Delete my account')
    // Holding the whole time deletes
    fireEvent.pointerDown(button)
    expect(button).toHaveAccessibleName('Keep holding…')
    act(() => vi.advanceTimersByTime(2000))
  } finally {
    vi.useRealTimers()
  }
  await waitFor(() => expect(bodyOf(api, 'DELETE')).toEqual({ confirm: 'alice' }))
})

test('many saved filters scroll in their own panel, with a count under it', async () => {
  const presets = Array.from({ length: 8 }, (_, i) => ({ name: `Filter ${i + 1}`, query: `page=${i}` }))
  mockApi(routes(meFixture, { '/api/presets': { body: { presets, limit: 20 } } }))
  renderWithProviders(<Settings />)
  const list = await screen.findByRole('list', { name: 'Saved filters: 8' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(8)
  expect(list).toHaveClass('max-h-64', 'overflow-y-auto')
  expect(screen.getByText('8 saved | scroll the list for more')).toBeInTheDocument()
})

test('sections run profile, stack, quest, plan, then appearance, data, security and delete', async () => {
  mockApi(routes())
  renderWithProviders(<Settings />)
  const nav = await screen.findByRole('navigation', { name: 'Settings sections' })
  expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual([
    'Your profile',
    'Your stack',
    'Weekly quest',
    'Plan and usage',
    'Appearance',
    'Your data',
    'GitHub and security',
    'Delete account',
  ])
})

test('the weekly goal presets work with the arrow keys, and Tab stops on one of them', async () => {
  const api = mockApi(routes({ ...meFixture, weeklyGoal: 1 }))
  renderWithProviders(<Settings />)
  const group = await screen.findByRole('radiogroup', { name: 'Weekly goal presets' })
  const radios = within(group).getAllByRole('radio')
  expect(radios.map((r) => r.tabIndex)).toEqual([-1, 0, -1, -1]) // only the checked one (Casual) is a Tab stop

  fireEvent.keyDown(radios[1], { key: 'ArrowRight' })
  expect(radios[2]).toHaveAttribute('aria-checked', 'true') // Steady
  expect(radios[2]).toHaveFocus()
  fireEvent.keyDown(radios[2], { key: 'End' })
  expect(radios[3]).toHaveAttribute('aria-checked', 'true') // Grinder
  fireEvent.keyDown(radios[3], { key: 'ArrowDown' })
  expect(radios[0]).toHaveAttribute('aria-checked', 'true') // wraps round to Off
  fireEvent.keyDown(radios[0], { key: 'ArrowLeft' })
  expect(radios[3]).toHaveAttribute('aria-checked', 'true')
  fireEvent.keyDown(radios[3], { key: 'Home' })
  expect(radios[0]).toHaveAttribute('aria-checked', 'true')
  await waitFor(() => expect(bodyOf(api, 'PATCH')).toEqual({ weeklyGoal: 0 })) // saves like a click
})

test('a custom weekly goal leaves the first preset as the Tab stop', async () => {
  mockApi(routes({ ...meFixture, weeklyGoal: 2 }))
  renderWithProviders(<Settings />)
  const radios = within(await screen.findByRole('radiogroup', { name: 'Weekly goal presets' })).getAllByRole('radio')
  expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1, -1])
  expect(radios.every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true)
})

test('the theme cards work with the arrow keys', async () => {
  mockApi(routes())
  renderWithProviders(<Settings />)
  const radios = within(await screen.findByRole('radiogroup', { name: 'Theme' })).getAllByRole('radio')
  const checked = radios.findIndex((r) => r.getAttribute('aria-checked') === 'true')
  fireEvent.keyDown(radios[checked], { key: 'ArrowRight' })
  const next = (checked + 1) % radios.length
  expect(radios[next]).toHaveAttribute('aria-checked', 'true')
  expect(radios[next]).toHaveFocus()
  expect(radios.map((r) => r.tabIndex).filter((t) => t === 0)).toHaveLength(1)
})
