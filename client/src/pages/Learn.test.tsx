import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Learn from './Learn'
import { mockApi, renderWithProviders, resourcesFixture } from '../test-utils'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('groups guides by topic, lists programs, and shows the templates', async () => {
  mockApi({ '/api/resources': { body: resourcesFixture } })
  renderWithProviders(<Learn />)
  const git = (await screen.findByRole('heading', { name: 'Git' })).closest('section')!
  expect(within(git).getByRole('link', { name: /Learn Git Branching/ })).toHaveAttribute('href', 'https://learngitbranching.js.org/')
  expect(screen.queryByRole('heading', { name: 'GitHub' })).not.toBeInTheDocument() // no items → no empty section
  expect(screen.getByRole('link', { name: /Google Summer of Code/ })).toBeInTheDocument()
  expect(screen.getByText('March (verify yearly)')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Asking to work on an issue' })).toBeInTheDocument()
})

test('copies a template to the clipboard', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  mockApi({ '/api/resources': { body: resourcesFixture } })
  renderWithProviders(<Learn />)
  const tpl = (await screen.findByRole('heading', { name: 'Asking to work on an issue' })).closest('li')!
  fireEvent.click(within(tpl).getByRole('button', { name: 'Copy' }))
  await waitFor(() => expect(within(tpl).getByRole('button', { name: 'Copied ✓' })).toBeInTheDocument())
  expect(writeText).toHaveBeenCalledWith("Hi! I'd like to work on this. My plan: {approach}.")
})

test('says so when the clipboard is blocked', async () => {
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
  mockApi({ '/api/resources': { body: resourcesFixture } })
  renderWithProviders(<Learn />)
  fireEvent.click((await screen.findAllByRole('button', { name: 'Copy' }))[0])
  expect(await screen.findByRole('button', { name: 'Select and copy it by hand' })).toBeInTheDocument()
})
