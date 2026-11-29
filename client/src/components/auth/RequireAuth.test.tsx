import { screen } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import RequireAuth from './RequireAuth'
import { meFixture, mockApi, renderWithProviders, signedIn, signedOut } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

function LoginProbe() {
  const loc = useLocation()
  return <p>login page{loc.search}</p>
}

function renderGuarded(adminOnly = false) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginProbe />} />
      <Route element={<RequireAuth adminOnly={adminOnly} />}>
        <Route path="/secret" element={<p>secret stuff</p>} />
      </Route>
    </Routes>,
    { route: '/secret' },
  )
}

test('sends signed-out users to /login', async () => {
  mockApi(signedOut)
  renderGuarded()
  expect(await screen.findByText('login page')).toBeInTheDocument()
  expect(screen.queryByText('secret stuff')).not.toBeInTheDocument()
})

test('explains a revoked GitHub token on the login page', async () => {
  mockApi({ '/api/me': { status: 401, body: { code: 'TOKEN_REVOKED' } } })
  renderGuarded()
  expect(await screen.findByText('login page?error=token_revoked')).toBeInTheDocument()
})

test('renders the page for signed-in users', async () => {
  mockApi(signedIn())
  renderGuarded()
  expect(await screen.findByText('secret stuff')).toBeInTheDocument()
})

test('shows the outage screen instead of the page when the database is down', async () => {
  mockApi({ '/api/me': { status: 503, body: { code: 'DB_UNAVAILABLE' } } })
  renderGuarded()
  expect(await screen.findByRole('heading', { name: 'Save vault offline' })).toBeInTheDocument()
  expect(screen.queryByText('secret stuff')).not.toBeInTheDocument()
  expect(screen.queryByText(/login page/)).not.toBeInTheDocument()
})

test('admin-only pages refuse non-admins and allow admins', async () => {
  mockApi(signedIn())
  const { unmount } = renderGuarded(true)
  expect(await screen.findByRole('alert')).toHaveTextContent(/admins only/i)
  unmount()
  mockApi(signedIn({ ...meFixture, isAdmin: true, plan: 'admin' }))
  renderGuarded(true)
  expect(await screen.findByText('secret stuff')).toBeInTheDocument()
})
