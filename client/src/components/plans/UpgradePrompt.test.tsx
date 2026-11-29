import type { ReactElement } from 'react'
import { render as rtlRender, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import UpgradePrompt from './UpgradePrompt'
import { ApiError } from '../../api/client'

const render = (ui: ReactElement) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>)

test('explains a used-up daily quota, mentions Pro and links to the plans', () => {
  render(<UpgradePrompt error={new ApiError(429, { code: 'QUOTA_EXCEEDED', feature: 'freshFetches', limit: 10, used: 10, resetsAt: '2026-11-28T00:00:00Z' })} />)
  expect(screen.getByRole('status')).toHaveTextContent(/used all of today's fresh GitHub searches/)
  expect(screen.getByRole('status')).toHaveTextContent(/keep browsing/)
  expect(screen.getByRole('status')).toHaveTextContent(/Pro/)
  expect(screen.getByRole('link', { name: 'Compare plans' })).toHaveAttribute('href', '/plans')
})

test('explains a plan feature limit', () => {
  render(<UpgradePrompt error={new ApiError(403, { code: 'PLAN_LIMIT', feature: 'maxSavedPresets', requiredPlan: 'pro' })} />)
  expect(screen.getByRole('status')).toHaveTextContent(/Free plan doesn't include more saved presets/)
})

test('renders nothing for other errors', () => {
  const { container } = rtlRender(<UpgradePrompt error={new ApiError(500, { code: 'SERVER_ERROR' })} />)
  expect(container).toBeEmptyDOMElement()
  const { container: c2 } = rtlRender(<UpgradePrompt error={new Error('x')} />)
  expect(c2).toBeEmptyDOMElement()
})
