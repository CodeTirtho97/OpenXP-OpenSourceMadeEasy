import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Navigate, Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import Wiki from './Wiki'
import { meFixture, mockApi, renderWithProviders, resourcesFixture, signedIn, signedOut } from '../test-utils'
import type { Resources } from '../types/resources'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// A fuller set than the shared fixture: every chapter and toolkit filter has something in it
const full: Resources = {
  ...resourcesFixture,
  learning: [
    ...resourcesFixture.learning.map((r) => (r.tag === 'git' ? { ...r, kind: 'interactive' as const, blurb: 'Visual puzzles for branches.' } : r)),
    { title: 'About pull requests', url: 'https://docs.github.com/en/pull-requests', tag: 'github', kind: 'docs' },
    { title: 'The Missing Semester', url: 'https://missing.csail.mit.edu/', tag: 'cli', kind: 'course' },
    { title: 'Good First Issue', url: 'https://goodfirstissue.dev/', tag: 'find-issues', kind: 'tool' },
    { title: 'Asking good questions', url: 'https://jvns.ca/blog/good-questions/', tag: 'communication', kind: 'guide' },
  ],
  programs: [...resourcesFixture.programs, { name: 'C4GT', url: 'https://codeforgovtech.in/', who: 'Students', window: 'Verify on site', notes: 'Mentored.' }],
  templates: [...resourcesFixture.templates, { id: 'follow-up', title: 'Following up', when: 'After a week.', text: 'Hi! Checking in.' }],
}
const visit = () => {
  mockApi({ ...signedOut, '/api/resources': { body: full } })
  return renderWithProviders(<Wiki />)
}

test('the headline, and a contents panel that jumps to each chapter with its number of reads', async () => {
  visit()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Everything you need to know to become a master at open-source contribution.')
  const contents = screen.getByRole('navigation', { name: 'Contents' })
  for (const [title, id] of [
    ['Understand open source', 'understand'],
    ['Build your toolkit', 'toolkit'],
    ['Practise and find issues', 'practise'],
    ['Communicate', 'communicate'],
  ])
    expect(within(contents).getByRole('link', { name: new RegExp(title) })).toHaveAttribute('href', `#${id}`)
  expect(await within(contents).findByRole('link', { name: /Build your toolkit.*3 reads/ })).toBeInTheDocument()
  expect(screen.queryByText(/STEP 1/)).not.toBeInTheDocument()
})

test('resource cards link out with the site’s own icon, kind, blurb and domain', async () => {
  visit()
  const card = await screen.findByRole('link', { name: /Learn Git Branching/ })
  expect(card).toHaveAttribute('href', 'https://learngitbranching.js.org/')
  expect(card).toHaveAttribute('target', '_blank')
  expect(card.querySelector('img')).toHaveAttribute('src', '/logos/learngitbranching.js.org.png')
  expect(within(card).getByText('Interactive')).toBeInTheDocument()
  expect(within(card).getByText('Visual puzzles for branches.')).toBeInTheDocument()
  expect(within(card).getByText('learngitbranching.js.org')).toBeInTheDocument()
  // Sub-sites use their parent's icon
  expect((await screen.findByRole('link', { name: /About pull requests/ })).querySelector('img')).toHaveAttribute('src', '/logos/github.com.png')
})

test('the toolkit covers Git, GitHub and the command line, with filter chips', async () => {
  visit()
  const toolkit = (await screen.findByRole('heading', { name: 'Build your toolkit', level: 2 })).closest('section')!
  expect(within(toolkit).getAllByRole('link')).toHaveLength(3)
  fireEvent.click(within(toolkit).getByRole('button', { name: /Command line/ }))
  expect(within(toolkit).getByRole('button', { name: /Command line/ })).toHaveAttribute('aria-pressed', 'true')
  expect(within(toolkit).getAllByRole('link')).toHaveLength(1)
  expect(within(toolkit).getByRole('link', { name: /The Missing Semester/ })).toBeInTheDocument()
  fireEvent.click(within(toolkit).getByRole('button', { name: /All/ }))
  expect(within(toolkit).getAllByRole('link')).toHaveLength(3)
})

test('practise: a safe first PR, issue finders, and OpenXP’s own finder', async () => {
  const { unmount } = visit()
  const practise = (await screen.findByRole('heading', { name: 'Practise and find issues', level: 2 })).closest('section')!
  expect(within(practise).getByRole('link', { name: /First Contributions/ })).toBeInTheDocument()
  expect(within(practise).getByRole('link', { name: /Good First Issue/ })).toBeInTheDocument()
  expect(within(practise).getByRole('link', { name: /Let OpenXP find one/ })).toHaveAttribute('href', '/login')
  unmount()
  mockApi({ ...signedIn(meFixture), '/api/resources': { body: full } })
  renderWithProviders(<Wiki />)
  expect(await screen.findByRole('link', { name: /Let OpenXP find one/ })).toHaveAttribute('href', '/explore')
})

test('communicate shows how to write each message: a weak one, an annotated good one, and why it works', async () => {
  visit()
  const tabs = await screen.findByRole('tablist', { name: 'Messages' })
  expect(within(tabs).getByRole('tab', { name: /Asking to work on an issue/ })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByText('Can I work on this?')).toBeInTheDocument()
  expect(screen.getByText('Show you looked')).toBeInTheDocument()

  fireEvent.click(within(tabs).getByRole('tab', { name: /Your PR description/ }))
  const panel = screen.getByRole('tabpanel', { name: 'Your PR description' })
  expect(within(panel).getByText('fixed the bug')).toBeInTheDocument()
  expect(within(panel).getByText('Fixes #482')).toBeInTheDocument()
  expect(within(panel).getByText('Link the issue')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Asking good questions/ })).toBeInTheDocument()
})

test('each message has its template to copy', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  visit()
  fireEvent.click(await screen.findByRole('button', { name: 'Copy the template' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Copied ✓' })).toBeInTheDocument())
  expect(writeText).toHaveBeenCalledWith("Hi! I'd like to work on this. My plan: {approach}.")
  fireEvent.click(screen.getByRole('tab', { name: /Following up/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Copy the template' }))
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('Hi! Checking in.'))
})

test('says so when the clipboard is blocked', async () => {
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
  visit()
  fireEvent.click(await screen.findByRole('button', { name: 'Copy the template' }))
  expect(await screen.findByRole('button', { name: 'Select and copy it by hand' })).toBeInTheDocument()
})

test('programs link out with their official logo (or an icon), who and when', async () => {
  visit()
  const gsoc = await screen.findByRole('link', { name: /Google Summer of Code/ })
  expect(gsoc).toHaveAttribute('href', 'https://summerofcode.withgoogle.com/')
  expect(gsoc.querySelector('img')).toHaveAttribute('src', '/logos/summerofcode.withgoogle.com.png')
  expect(within(gsoc).getByText(/March \(verify yearly\)/)).toBeInTheDocument()
  // No logo on file: an icon instead of a broken image
  expect(screen.getByRole('link', { name: /C4GT/ }).querySelector('img')).toBeNull()
})

test('visitors are invited to sign in; signed-in users go to their dashboard', async () => {
  const { unmount } = visit()
  expect(await screen.findByRole('heading', { name: 'Sign in to go further' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Start with GitHub/ })).toHaveAttribute('href', '/login')
  for (const perk of ['Your starter path', 'Docs for every issue', 'A Tracker', 'The GSoC meter']) expect(screen.getByText(perk)).toBeInTheDocument()
  unmount()
  mockApi({ ...signedIn(meFixture), '/api/resources': { body: full } })
  renderWithProviders(<Wiki />)
  expect(await screen.findByRole('link', { name: /Go to your dashboard/ })).toHaveAttribute('href', '/dashboard')
})

test('the old /learn address leads to the Wiki', async () => {
  mockApi({ ...signedOut, '/api/resources': { body: full } })
  renderWithProviders(
    <Routes>
      <Route path="/wiki" element={<Wiki />} />
      <Route path="/learn" element={<Navigate to="/wiki" replace />} />
    </Routes>,
    { route: '/learn' },
  )
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/become a master/)
})
