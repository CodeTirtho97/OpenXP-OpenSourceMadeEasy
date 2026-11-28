import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Settings from './Settings'
import { meFixture, mockApi, renderWithProviders, signedIn } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const bodyOf = (api: ReturnType<typeof mockApi>, method: string) => {
  const call = api.mock.calls.find(([, init]) => init?.method === method)
  return call ? JSON.parse(String(call[1]!.body)) : undefined
}

test('saves languages and weekly goal', async () => {
  const api = mockApi({ ...signedIn(), 'PATCH /api/me': (body) => ({ body: { ...meFixture, ...(body as object) } }) })
  renderWithProviders(<Settings />)
  fireEvent.click(await screen.findByRole('button', { name: 'Python' }))
  fireEvent.click(screen.getByRole('button', { name: 'Java' })) // deselect
  fireEvent.change(screen.getByLabelText('Other language'), { target: { value: 'Elixir' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  fireEvent.change(screen.getByLabelText(/Weekly goal/), { target: { value: '3' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }))
  expect(await screen.findByText('Saved.')).toBeInTheDocument()
  expect(bodyOf(api, 'PATCH')).toEqual({ preferredLangs: ['Python', 'Elixir'], weeklyGoal: 3 })
})

test('shows the plan and its limits with today’s usage', async () => {
  mockApi(signedIn())
  renderWithProviders(<Settings />)
  expect(await screen.findByText('Fresh GitHub searches per day')).toBeInTheDocument()
  expect(screen.getByText(/3 used/)).toBeInTheDocument()
  expect(screen.getByText('Markdown, LaTeX')).toBeInTheDocument()
  expect(screen.getByText(/granted by the admin/)).toBeInTheDocument()
})

test('account deletion needs the login typed exactly, then calls DELETE with it', async () => {
  const api = mockApi({ ...signedIn(), 'DELETE /api/me': { body: { ok: true } } })
  renderWithProviders(<Settings />)
  const button = await screen.findByRole('button', { name: 'Delete my account' })
  expect(button).toBeDisabled()
  const input = screen.getByLabelText(/to confirm/)
  fireEvent.change(input, { target: { value: 'Alice' } })
  expect(button).toBeDisabled() // case-sensitive
  fireEvent.change(input, { target: { value: 'alice' } })
  expect(button).toBeEnabled()
  fireEvent.click(button)
  await waitFor(() => expect(bodyOf(api, 'DELETE')).toEqual({ confirm: 'alice' }))
})
