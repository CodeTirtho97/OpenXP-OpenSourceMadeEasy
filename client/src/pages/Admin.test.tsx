import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Admin from './Admin'
import { adminUserFixture, mockApi, renderWithProviders } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const users = [
  adminUserFixture({ githubId: 999, login: 'the-admin', plan: 'admin' }),
  adminUserFixture({ githubId: 101, login: 'alice' }),
  adminUserFixture({ githubId: 202, login: 'bob', plan: 'pro', storedPlan: 'pro', planExpiresAt: '2027-01-31T23:59:59Z' }),
]

test('lists users with plan, level and usage', async () => {
  mockApi({ '/api/admin/users': { body: { users } } })
  renderWithProviders(<Admin />)
  const row = (await screen.findByText('bob')).closest('tr')!
  expect(within(row).getByText('Pro', { selector: 'span' })).toBeInTheDocument()
  expect(within(row).getByText(/until/)).toBeInTheDocument()
  expect(screen.getByText(/set in ADMIN_GITHUB_IDS/)).toBeInTheDocument()
})

test('grants Pro with an expiry date', async () => {
  const api = mockApi({ '/api/admin/users': { body: { users } }, 'POST /api/admin/users/101/plan': { body: { plan: 'pro' } } })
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
  const api = mockApi({ '/api/admin/users': { body: { users } }, 'POST /api/admin/users/202/plan': { body: { plan: 'free' } } })
  renderWithProviders(<Admin />)
  fireEvent.change(await screen.findByLabelText('Plan for bob'), { target: { value: 'free' } })
  fireEvent.click(within(screen.getByText('bob').closest('tr')!).getByRole('button', { name: 'Save' }))
  await waitFor(() => {
    const call = api.mock.calls.find(([url]) => url === '/api/admin/users/202/plan')
    expect(JSON.parse(String(call![1]!.body))).toEqual({ plan: 'free', expiresAt: null })
  })
})
