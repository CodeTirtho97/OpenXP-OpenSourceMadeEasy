import { act, fireEvent, screen, within } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import Login from './Login'
import { mockApi, renderWithProviders, signedIn, signedOut } from '../test-utils'
import { goTo } from '../utils/navigate'

vi.mock('../utils/navigate', () => ({ goTo: vi.fn() }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.mocked(goTo).mockClear()
})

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
  expect(screen.getByText('Read-only, public data')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy')
  expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms')
  // The legal links sit in the sign-in card, right under the button
  const button = screen.getByRole('link', { name: /Sign in with GitHub/ })
  expect(button.parentElement).toContainElement(screen.getByRole('link', { name: 'Privacy policy' }))
  expect(button.compareDocumentPosition(screen.getByRole('link', { name: 'Terms' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('one button for new and returning players alike', async () => {
  mockApi(signedOut)
  renderLogin()
  expect(screen.getByText(/New here or coming back/)).toBeInTheDocument()
  expect(screen.getAllByRole('link', { name: /with GitHub/ })).toHaveLength(1)
})

test('after an error the button offers to try again', async () => {
  mockApi(signedOut)
  renderLogin('/login?error=oauth_failed')
  expect(screen.getByRole('link', { name: /Try again with GitHub/ })).toHaveAttribute('href', '/api/auth/login')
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

test('after the click it connects, then signs you in (wording fits new and returning users)', async () => {
  mockApi(signedOut)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  renderLogin()
  vi.useFakeTimers()
  const button = screen.getByRole('link', { name: /Sign in with GitHub/ })
  fireEvent.click(button)
  expect(button).toHaveTextContent('Connecting to GitHub…')
  expect(button).toHaveAttribute('aria-busy', 'true')
  await act(() => vi.advanceTimersByTimeAsync(700))
  expect(button).toHaveTextContent('Signing you in…')
  expect(goTo).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(500))
  expect(goTo).toHaveBeenCalledWith('/api/auth/login')
  // A second click while busy does nothing
  fireEvent.click(button)
  expect(goTo).toHaveBeenCalledTimes(1)
})

test('with reduced motion the link is followed straight away', async () => {
  mockApi(signedOut)
  renderLogin()
  const button = screen.getByRole('link', { name: /Sign in with GitHub/ })
  const event = new MouseEvent('click', { bubbles: true, cancelable: true })
  button.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(false)
  expect(button).toHaveTextContent('Sign in with GitHub')
})

test('the game loop highlights one step at a time; pointing at a step selects it', async () => {
  mockApi(signedOut)
  renderLogin()
  const loop = screen.getByRole('list', { name: 'How it works' })
  for (const step of ['Find an issue', 'Ship a PR', 'Earn XP']) expect(within(loop).getByText(step)).toBeInTheDocument()
  expect(within(loop).getByText('Find an issue')).toHaveAttribute('aria-current', 'step')
  fireEvent.pointerEnter(within(loop).getByText('Earn XP'))
  expect(within(loop).getByText('Earn XP')).toHaveAttribute('aria-current', 'step')
  expect(within(loop).getByText('Find an issue')).not.toHaveAttribute('aria-current')
})

test('why GitHub and how data is kept safe are shown up front, before the click', async () => {
  mockApi(signedOut)
  renderLogin()
  const trust = screen.getByRole('region', { name: /Safe, simple and read-only/ })
  for (const title of ['Why GitHub?', 'Read-only, public data', 'Kept safe', 'Yours to delete']) expect(within(trust).getByText(title)).toBeInTheDocument()
  expect(within(trust).getByText(/Your GitHub token is encrypted/)).toHaveTextContent('Your GitHub token is encrypted (AES-256-GCM).')
  expect(within(trust).queryByRole('button')).toBeNull()
})
