import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import Login from './Login'
import { mockApi, renderWithProviders, signedIn, signedOut } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const renderLogin = (route = '/login') =>
  renderWithProviders(
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/dashboard" element={<p>dashboard</p>} />
    </Routes>,
    { route },
  )

test('links to the server-side GitHub sign-in and explains read-only access', async () => {
  mockApi(signedOut)
  renderLogin()
  expect(screen.getByRole('link', { name: /Sign in with GitHub/ })).toHaveAttribute('href', '/api/auth/login')
  expect(screen.getByText(/read-only/)).toBeInTheDocument()
})

test.each([
  ['access_denied', /cancelled/],
  ['state_mismatch', /expired/],
  ['github_unreachable', /Couldn't reach GitHub/],
  ['token_revoked', /revoked or expired/],
  ['something_new', /Sign-in failed/],
])('shows a friendly message for ?error=%s', async (code, text) => {
  mockApi(signedOut)
  renderLogin(`/login?error=${code}`)
  expect(screen.getByRole('alert')).toHaveTextContent(text)
})

test('signed-in users are sent to the dashboard', async () => {
  mockApi(signedIn())
  renderLogin()
  expect(await screen.findByText('dashboard')).toBeInTheDocument()
})
