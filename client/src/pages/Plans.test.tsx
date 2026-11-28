import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Plans from './Plans'
import { meFixture, mockApi, renderWithProviders, signedIn, signedOut } from '../test-utils'
import { plansFixture } from '../test-fixtures'
import { proRequestMail } from '../components/plans/proRequestMail'

afterEach(() => vi.unstubAllGlobals())

const plan = (name: 'Free' | 'Pro') => screen.getByRole('heading', { name: new RegExp(`^${name}`), level: 2 }).closest('article')!
const proHeading = () => screen.findByRole('heading', { name: /^Pro/, level: 2 })

test('compares Free and Pro with the live limits; Pro is shown as early access in beta', async () => {
  mockApi({ ...signedOut, '/api/config/plans': { body: plansFixture } })
  renderWithProviders(<Plans />)
  await proHeading()
  const free = plan('Free')
  const pro = plan('Pro')
  const row = (card: HTMLElement, label: string) => within(card).getByText(label).closest('li')!
  expect(row(free, 'Fresh GitHub searches')).toHaveTextContent('10')
  expect(row(pro, 'Fresh GitHub searches')).toHaveTextContent('100')
  expect(row(free, 'Issues in progress')).toHaveTextContent('5')
  expect(row(pro, 'Issues in progress')).toHaveTextContent('Unlimited')
  expect(within(row(free, 'Saved filter presets')).getByLabelText('Not included')).toBeInTheDocument()
  expect(within(pro).getByText('Early access | Beta')).toBeInTheDocument()
  expect(within(pro).getByText('Open to a few testers now. Everyone later.')).toBeInTheDocument()
  expect(within(pro).getByText(/Planned limits/)).toBeInTheDocument()
  expect(within(pro).getByText('Invite-only')).toBeInTheDocument()
  expect(screen.queryByText(/during the beta/i)).not.toBeInTheDocument()
  expect(screen.queryByText(/LaTeX/)).not.toBeInTheDocument()
})

test('visitors get a sign-up button; the questions are answered', async () => {
  mockApi({ ...signedOut, '/api/config/plans': { body: plansFixture } })
  renderWithProviders(<Plans />)
  expect(await screen.findByRole('link', { name: /Start free with GitHub/ })).toHaveAttribute('href', '/login')
  expect(screen.getByRole('heading', { name: 'Questions' })).toBeInTheDocument()
  expect(screen.getByText('Does Pro earn more XP?')).toBeInTheDocument()
  expect(screen.getByText(/Scoring is identical on every plan/)).toBeInTheDocument()
})

test('Request early access: opens a ready-made email to the address from the server', async () => {
  mockApi({ ...signedIn(), '/api/config/plans': { body: plansFixture } })
  renderWithProviders(<Plans />)
  await proHeading()
  const toggle = await within(plan('Pro')).findByRole('button', { name: /Request early access/ })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(toggle)
  expect(screen.getByLabelText('Your GitHub username')).toHaveValue('alice') // filled in when signed in
  fireEvent.click(screen.getByLabelText('More fresh searches a day'))
  const link = screen.getByRole('link', { name: /Open email to the admin/ })
  const href = link.getAttribute('href')!
  expect(href.startsWith('mailto:pro-requests@example.com?')).toBe(true)
  const params = new URLSearchParams(href.split('?')[1])
  expect(params.get('subject')).toBe('OpenXP Pro request: @alice')
  expect(params.get('body')).toContain('- More fresh searches a day')
  expect(params.get('body')).toContain('Current plan: Free')
})

test('with no request address, Pro says plainly it is invite-only, with nothing to open', async () => {
  mockApi({ ...signedOut, '/api/config/plans': { body: { ...plansFixture, requestEmail: null } } })
  renderWithProviders(<Plans />)
  await proHeading()
  const pro = plan('Pro')
  expect(within(pro).getByText('Early access is invite-only for now')).toBeInTheDocument()
  expect(within(pro).queryByRole('button', { name: /Request/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Open email/ })).not.toBeInTheDocument()
})

test('signed-in Pro users see their plan, and no request form', async () => {
  mockApi({ ...signedIn({ ...meFixture, plan: 'pro' }), '/api/config/plans': { body: plansFixture } })
  renderWithProviders(<Plans />)
  await proHeading()
  expect(await within(plan('Pro')).findByText('Your plan')).toBeInTheDocument()
  expect(within(plan('Free')).queryByText('Your plan')).not.toBeInTheDocument()
  expect(within(plan('Pro')).getByText(/You already have Pro/)).toBeInTheDocument()
  expect(within(plan('Pro')).queryByRole('button', { name: /Request early access/ })).not.toBeInTheDocument()
})

test('the request email reads well even with nothing filled in', () => {
  const mail = proRequestMail({ login: '', plan: null, needs: [], about: '  ' })
  expect(mail.subject).toBe('OpenXP Pro request')
  expect(mail.body).toContain('GitHub: (not given)')
  expect(mail.body).toContain('Current plan: not signed in yet')
  expect(mail.body).not.toContain('About me')
})

test('a question opens and closes smoothly; a closed answer is hidden from keyboard and screen readers', async () => {
  mockApi({ ...signedOut, '/api/config/plans': { body: plansFixture } })
  renderWithProviders(<Plans />)
  const q = await screen.findByRole('button', { name: /When do daily limits reset/ })
  const answer = screen.getByText(/At 00:00 UTC/)
  expect(q).toHaveAttribute('aria-expanded', 'false')
  expect(answer).toHaveAttribute('inert')
  fireEvent.click(q)
  expect(q).toHaveAttribute('aria-expanded', 'true')
  expect(answer).not.toHaveAttribute('inert')
  expect(answer.closest('[role="region"]')!.className).toContain('grid-rows-[1fr]') // animates open
  fireEvent.click(q)
  expect(q).toHaveAttribute('aria-expanded', 'false')
})
