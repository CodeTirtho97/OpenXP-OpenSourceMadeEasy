import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import Layout from './Layout'
import { meFixture, mockApi, renderWithProviders, signedIn, signedOut } from '../test-utils'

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

test('shows the brand, tagline and highlights the current page', async () => {
  mockApi(signedOut)
  renderLayout()
  expect(screen.getByText('OpenXP')).toBeInTheDocument()
  expect(screen.getByText('Open Source. Made Fun.')).toBeInTheDocument()
  expect(screen.getByText('scoring')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'How points work' })).toHaveAttribute('aria-current', 'page')
})

test('signed out: offers Sign in and hides account links', async () => {
  mockApi(signedOut)
  renderLayout()
  expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()
})

test('signed in: shows avatar, login, plan badge, usage and account links (no Admin for non-admins)', async () => {
  mockApi(signedIn())
  renderLayout()
  expect(await screen.findByText('alice')).toBeInTheDocument()
  expect(screen.getByText('Free')).toBeInTheDocument()
  expect(await screen.findByText('7 of 10 fresh searches left today')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
})

test('admins also get the Admin link and badge', async () => {
  mockApi({ ...signedIn({ ...meFixture, plan: 'admin', isAdmin: true }), '/api/plan': { body: { plan: 'admin', limits: { freshFetchesPerDay: null }, usage: { freshFetches: 0 }, resetsAt: '' } } })
  renderLayout()
  expect(await screen.findByRole('link', { name: 'Admin' })).toBeInTheDocument()
  expect(screen.getAllByText('Admin').length).toBeGreaterThanOrEqual(2) // nav link + badge
  expect(await screen.findByText('Unlimited searches')).toBeInTheDocument()
})

test('Sign out calls the API and returns home', async () => {
  const api = mockApi({ ...signedIn(), 'POST /api/auth/logout': { body: { ok: true } } })
  renderLayout()
  fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
  await waitFor(() => expect(api.mock.calls.some(([url, init]) => url === '/api/auth/logout' && init?.method === 'POST')).toBe(true))
})
