import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Link, Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import Layout from './Layout'
import { meFixture, mockApi, renderWithProviders, signedIn, signedOut } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

function renderLayout(route = '/how-it-works') {
  return renderWithProviders(
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<p>home</p>} />
        <Route path="how-it-works" element={<p>scoring</p>} />
      </Route>
    </Routes>,
    { route },
  )
}

const openAccountMenu = async () => fireEvent.click(await screen.findByRole('button', { name: 'Account menu' }))

test('shows the brand, tagline and highlights the current page', async () => {
  mockApi(signedOut)
  renderLayout()
  const header = screen.getByRole('banner')
  expect(within(header).getByText('OpenXP')).toBeInTheDocument()
  expect(within(header).getByText('Open Source. Made Fun.')).toBeInTheDocument()
  expect(screen.getByText('scoring')).toBeInTheDocument()
  expect(within(header).getByRole('link', { name: 'Scoring' })).toHaveAttribute('aria-current', 'page')
})

test('signed out: offers Sign in and hides account links', async () => {
  mockApi(signedOut)
  renderLayout()
  expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  expect(screen.queryByRole('button', { name: 'Account menu' })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()
})

test('signed in: the account menu shows login, plan badge, usage and account links (no Admin for non-admins)', async () => {
  mockApi(signedIn())
  renderLayout()
  expect(await screen.findByRole('link', { name: 'Dashboard' })).toBeInTheDocument()
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  await openAccountMenu()
  const menu = screen.getByRole('menu')
  expect(within(menu).getByText('alice')).toBeInTheDocument()
  expect(within(menu).getByText('Free')).toBeInTheDocument()
  expect(await within(menu).findByText('7 of 10 fresh searches left today')).toBeInTheDocument()
  expect(within(menu).getByRole('menuitem', { name: 'Settings' })).toHaveAttribute('href', '/settings')
  expect(within(menu).queryByRole('menuitem', { name: 'Admin' })).not.toBeInTheDocument()
})

test('admins also get the Admin link and badge', async () => {
  mockApi({ ...signedIn({ ...meFixture, plan: 'admin', isAdmin: true }), '/api/plan': { body: { plan: 'admin', limits: { freshFetchesPerDay: null }, usage: { freshFetches: 0 }, resetsAt: '' } } })
  renderLayout()
  await openAccountMenu()
  const menu = screen.getByRole('menu')
  expect(within(menu).getByRole('menuitem', { name: 'Admin' })).toHaveAttribute('href', '/admin')
  expect(within(menu).getAllByText('Admin')).toHaveLength(2) // menu link + plan badge
  expect(await within(menu).findByText('Unlimited searches')).toBeInTheDocument()
})

test('the account menu closes on Escape', async () => {
  mockApi(signedIn())
  renderLayout()
  await openAccountMenu()
  expect(screen.getByRole('menu')).toBeInTheDocument()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
})

test('Sign out calls the API and returns home', async () => {
  const api = mockApi({ ...signedIn(), 'POST /api/auth/logout': { body: { ok: true } } })
  renderLayout()
  await openAccountMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }))
  await waitFor(() => expect(api.mock.calls.some(([url, init]) => url === '/api/auth/logout' && init?.method === 'POST')).toBe(true))
})

test('the theme toggle switches between dark and light and remembers the choice', () => {
  mockApi(signedOut)
  document.documentElement.classList.add('dark')
  renderLayout()
  fireEvent.click(screen.getByRole('button', { name: 'Switch to Light Mode' }))
  expect(document.documentElement.classList.contains('dark')).toBe(false)
  expect(localStorage.getItem('openxp-theme')).toBe('light')
  fireEvent.click(screen.getByRole('button', { name: 'Switch to Dark Mode' }))
  expect(document.documentElement.classList.contains('dark')).toBe(true)
  expect(localStorage.getItem('openxp-theme')).toBe('dark')
})

test('plans are one click away: in the nav for visitors, in the account menu when signed in', async () => {
  mockApi(signedOut)
  const { unmount } = renderLayout()
  expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Plans' })).toHaveAttribute('href', '/plans')
  unmount()
  mockApi(signedIn())
  renderLayout()
  await openAccountMenu()
  expect(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Compare plans' })).toHaveAttribute('href', '/plans')
  expect(within(screen.getByRole('navigation', { name: 'Main' })).queryByRole('link', { name: 'Plans' })).not.toBeInTheDocument()
})

test('account menu works from the keyboard: focus moves in, arrows move, Escape returns to the button', async () => {
  mockApi(signedIn({ ...meFixture, isAdmin: true, plan: 'admin' }))
  renderLayout()
  await openAccountMenu()
  const menu = screen.getByRole('menu', { name: 'Account' })
  const items = within(menu).getAllByRole('menuitem')
  expect(items.map((i) => i.textContent)).toEqual(['Settings', 'Plans', 'Admin', 'Sign out'])
  await waitFor(() => expect(items[0]).toHaveFocus())

  fireEvent.keyDown(menu, { key: 'ArrowDown' })
  expect(items[1]).toHaveFocus()
  fireEvent.keyDown(menu, { key: 'End' })
  expect(items[3]).toHaveFocus()
  fireEvent.keyDown(menu, { key: 'ArrowDown' })
  expect(items[0]).toHaveFocus() // wraps round
  fireEvent.keyDown(menu, { key: 'ArrowUp' })
  expect(items[3]).toHaveFocus()

  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Account menu' })).toHaveFocus()
})

test('the phone menu closes on Escape, on a tap outside, and when the page changes', async () => {
  mockApi(signedOut)
  renderWithProviders(
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<p>home</p>} />
        <Route path="how-it-works" element={<Link to="/">back home</Link>} />
      </Route>
    </Routes>,
    { route: '/how-it-works' },
  )
  const toggle = await screen.findByRole('button', { name: 'Open menu' })
  const isOpen = () => screen.getByRole('button', { name: /menu$/ }).getAttribute('aria-expanded') === 'true'

  fireEvent.click(toggle)
  expect(isOpen()).toBe(true)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(isOpen()).toBe(false)
  expect(screen.getByRole('button', { name: 'Open menu' })).toHaveFocus()

  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
  fireEvent.pointerDown(screen.getByRole('main'))
  expect(isOpen()).toBe(false)

  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
  fireEvent.click(screen.getByRole('link', { name: 'back home' })) // a page change not made from the menu itself
  expect(await screen.findByText('home')).toBeInTheDocument()
  expect(isOpen()).toBe(false)
})
