import { screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Dashboard from './Dashboard'
import { meFixture, mockApi, renderWithProviders, signedIn } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

test('shows level, XP and progress to the next level', async () => {
  mockApi(signedIn())
  renderWithProviders(<Dashboard />)
  expect(await screen.findByText('Welcome, alice!')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'L1 Rookie' })).toBeInTheDocument()
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
  expect(screen.getByText('60 XP to L2 Explorer')).toBeInTheDocument()
})

test('nudges users without languages to Settings', async () => {
  mockApi(signedIn({ ...meFixture, preferredLangs: [] }))
  renderWithProviders(<Dashboard />)
  expect(await screen.findByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
})
