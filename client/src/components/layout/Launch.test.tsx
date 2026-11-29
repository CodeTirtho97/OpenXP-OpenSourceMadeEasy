import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import ErrorBoundary from '../errors/ErrorBoundary'
import Layout from './Layout'
import Welcome from '../dashboard/Welcome'
import { Privacy, Terms } from '../../pages/Legal'
import NotFound from '../../pages/NotFound'
import { meFixture, mockApi, renderWithProviders, signedOut } from '../../test-utils'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const onboarding = (o: Partial<NonNullable<typeof meFixture.onboarding>>) => ({ ...meFixture, onboarding: { languages: false, searched: false, claimed: false, done: false, dismissed: false, ...o } })

test('the welcome checklist shows the three steps and highlights the next one', () => {
  mockApi({})
  renderWithProviders(<Welcome me={onboarding({ languages: true })} />)
  expect(screen.getByText('Pick your languages')).toHaveClass('line-through')
  expect(screen.getByRole('link', { name: 'Run your first search' })).toHaveAttribute('href', '/explore')
  expect(screen.getByRole('link', { name: 'Run your first search' }).className).toContain('font-semibold')
  expect(screen.getByRole('link', { name: 'Claim or save a starter issue' })).toBeInTheDocument()
})

test('the welcome checklist disappears when done or dismissed, and Hide dismisses it', async () => {
  const api = mockApi({ 'PATCH /api/me': { body: onboarding({ dismissed: true }) } })
  const { unmount } = renderWithProviders(<Welcome me={onboarding({ languages: true, searched: true, claimed: true, done: true })} />)
  expect(screen.queryByText(/Three steps/)).not.toBeInTheDocument()
  unmount()
  renderWithProviders(<Welcome me={onboarding({})} />)
  fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
  await waitFor(() => {
    const call = api.mock.calls.find(([u, i]) => u === '/api/me' && i?.method === 'PATCH')
    expect(JSON.parse(String(call![1]!.body))).toEqual({ onboardingDismissed: true })
  })
})

test('privacy page explains what is stored, what never happens, and how to delete everything', () => {
  render(
    <MemoryRouter>
      <Privacy />
    </MemoryRouter>,
  )
  expect(screen.getByRole('heading', { name: 'What we store' })).toBeInTheDocument()
  expect(screen.getByText(/encrypted \(AES-256-GCM\)/)).toBeInTheDocument()
  expect(screen.getByText(/never write to GitHub for you/)).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Delete everything' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
  // In-short chips and a contents list that jumps to each section
  expect(within(screen.getByRole('list', { name: 'In short' })).getByText('No ads, no tracking')).toBeInTheDocument()
  const contents = screen.getByRole('navigation', { name: 'On this page' })
  expect(within(contents).getByRole('link', { name: /Delete everything/ })).toHaveAttribute('href', '#delete')
  expect(within(contents).getByRole('link', { name: /What we store/ })).toHaveAttribute('aria-current', 'location')
  expect(screen.getByRole('link', { name: 'Read next: Terms' })).toHaveAttribute('href', '/terms')
})

test('terms page lists the six house rules and links to privacy', () => {
  render(
    <MemoryRouter>
      <Terms />
    </MemoryRouter>,
  )
  expect(screen.getByText(/not a certification/)).toBeInTheDocument()
  expect(within(screen.getByRole('heading', { name: 'House rules' }).closest('section')!).getAllByRole('listitem')).toHaveLength(6)
  expect(screen.queryByRole('navigation', { name: 'On this page' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
})

test('the footer links to privacy and terms', async () => {
  mockApi(signedOut)
  renderWithProviders(
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<p>home</p>} />
      </Route>
    </Routes>,
  )
  expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
  expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms')
})

test('the 404 page hides the navigation and footer links, keeping only the logo and theme toggle', async () => {
  mockApi(signedOut)
  renderWithProviders(
    <Routes>
      <Route element={<Layout />}>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>,
    { route: '/nowhere' },
  )
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  expect(screen.queryByRole('navigation', { name: 'Legal' })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  expect(screen.getAllByRole('link')).toHaveLength(1) // the logo, back home
})

test('a crashing page shows the crash screen with a Reload button', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const Boom = () => {
    throw new Error('boom')
  }
  render(
    <ErrorBoundary>
      <Boom />
    </ErrorBoundary>,
  )
  expect(screen.getByRole('heading', { name: 'Crash landing' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'A rocket crash-landed in a crater, smoking' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
})
