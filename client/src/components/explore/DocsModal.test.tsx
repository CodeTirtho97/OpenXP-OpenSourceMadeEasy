import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import IssueCard from './IssueCard'
import { feedIssue, mockApi, renderWithProviders, resourcesFixture } from '../../test-utils'
import { fillTemplate } from '../../api/resources'

afterEach(() => vi.unstubAllGlobals())

const docs = {
  repo: 'acme/app',
  links: [
    { kind: 'readme', title: 'README', url: 'https://github.com/acme/app#readme' },
    { kind: 'contributing', title: 'Contributing guide', url: 'https://github.com/acme/app/blob/main/CONTRIBUTING.md' },
    { kind: 'language', title: 'Java docs', url: 'https://dev.java/learn/', extra: [{ title: 'Testing', url: 'https://junit.org/' }] },
    { kind: 'tech', title: 'Spring docs', url: 'https://docs.spring.io/', extra: [{ title: 'Testing', url: 'https://junit.org' }] },
    { kind: 'tech', title: 'GitHub Actions docs', url: 'https://docs.github.com/actions' },
  ],
}

function openDocs() {
  renderWithProviders(<IssueCard issue={feedIssue(7)} />)
  fireEvent.click(screen.getByRole('button', { name: 'Help' }))
  return screen.findByRole('dialog', { name: 'Everything to read for this mission' })
}

test('Docs opens a centred window: the repo, its language and tools, Git and GitHub, and the OpenXP Wiki', async () => {
  mockApi({ '/api/repos/r1/docs': { body: docs }, '/api/resources': { body: resourcesFixture } })
  const dialog = await openDocs()
  const column = (name: string) => within(within(dialog).getByRole('region', { name }))
  await waitFor(() => expect(column('This repo').getAllByRole('link')).toHaveLength(2))
  const [first, second] = column('This repo').getAllByRole('link')
  expect(first).toHaveTextContent(/^Contributing guideStart here/) // the guide leads, marked by a label (no highlighted box)
  expect(second).toHaveTextContent(/^README/)
  expect(column('Language and tools').getByRole('link', { name: /^Java docs/ })).toHaveAttribute('href', 'https://dev.java/learn/')
  // The same page twice (junit.org/ and junit.org) shows once; GitHub Actions isn't listed
  expect(column('Language and tools').getAllByRole('link', { name: /Testing/ })).toHaveLength(1)
  expect(column('Language and tools').getByRole('link', { name: /Spring docs/ })).toBeInTheDocument()
  expect(column('Language and tools').queryByRole('link', { name: /GitHub Actions/ })).not.toBeInTheDocument()
  expect(await column('Git and GitHub').findByRole('link', { name: /Learn Git Branching/ })).toBeInTheDocument()
  expect(column('Learn on OpenXP').getByRole('link', { name: /Build your toolkit/ })).toHaveAttribute('href', '/wiki#toolkit')
  expect(within(dialog).getByRole('link', { name: /Open the issue on GitHub/ })).toHaveAttribute('href', 'https://github.com/acme/app/issues/7')
  expect(within(dialog).queryByRole('button', { name: /Copy/ })).not.toBeInTheDocument() // no message templates here
})

test('closes with the Close button and with Escape', async () => {
  mockApi({ '/api/repos/r1/docs': { body: docs }, '/api/resources': { body: resourcesFixture } })
  await openDocs()
  fireEvent.keyDown(document, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  fireEvent.click(screen.getByRole('button', { name: 'Help' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('fillTemplate fills known placeholders and leaves the rest', () => {
  expect(fillTemplate('Fixes #{issue} by {change}', { issue: 12 })).toBe('Fixes #12 by {change}')
})
