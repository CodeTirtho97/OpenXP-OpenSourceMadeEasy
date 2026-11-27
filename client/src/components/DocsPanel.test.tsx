import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import IssueCard from './IssueCard'
import { feedIssue, mockApi, renderWithProviders, resourcesFixture } from '../test-utils'
import { fillTemplate } from '../api/resources'

afterEach(() => vi.unstubAllGlobals())

const docs = {
  repo: 'acme/app',
  links: [
    { kind: 'contributing', title: 'Contributing guide', url: 'https://github.com/acme/app/blob/main/CONTRIBUTING.md' },
    { kind: 'readme', title: 'README', url: 'https://github.com/acme/app#readme' },
    { kind: 'language', title: 'Java docs', url: 'https://dev.java/learn/', extra: [{ title: 'Testing', url: 'https://junit.org/' }] },
    { kind: 'tech', title: 'Spring docs', url: 'https://docs.spring.io/' },
  ],
}

test('the 📚 Docs button opens a drawer with the reading list and prefilled messages', async () => {
  mockApi({ '/api/repos/r1/docs': { body: docs }, '/api/resources': { body: resourcesFixture } })
  renderWithProviders(<IssueCard issue={feedIssue(7)} />)
  fireEvent.click(screen.getByRole('button', { name: '📚 Docs' }))
  const dialog = await screen.findByRole('dialog', { name: 'Before you start' })
  expect(dialog).toBeInTheDocument()
  const links = await screen.findAllByRole('link', { name: /docs ↗|guide ↗|README ↗/ })
  expect(links.map((l) => l.textContent)).toEqual(['Contributing guide ↗', 'README ↗', 'Java docs ↗', 'Spring docs ↗'])
  expect(screen.getByRole('link', { name: 'Testing' })).toHaveAttribute('href', 'https://junit.org/')
  expect(await screen.findByText('**Why:** Fixes #7')).toBeInTheDocument() // issue number filled in
})

test('closes with the Close button and with Escape', async () => {
  mockApi({ '/api/repos/r1/docs': { body: docs }, '/api/resources': { body: resourcesFixture } })
  renderWithProviders(<IssueCard issue={feedIssue(7)} />)
  fireEvent.click(screen.getByRole('button', { name: '📚 Docs' }))
  await screen.findByRole('dialog')
  fireEvent.keyDown(window, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  fireEvent.click(screen.getByRole('button', { name: '📚 Docs' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('fillTemplate fills known placeholders and leaves the rest', () => {
  expect(fillTemplate('Fixes #{issue} by {change}', { issue: 12 })).toBe('Fixes #12 by {change}')
})
