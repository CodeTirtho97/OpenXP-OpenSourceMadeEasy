import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Home from './Home'

beforeEach(() => vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) })))
afterEach(() => vi.unstubAllGlobals())

function renderHome() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('shows the headline, tagline, sign-in and a link to the scoring page', () => {
  renderHome()
  expect(screen.getByRole('heading', { level: 1, name: 'Level up in open-source contributions.' })).toBeInTheDocument()
  expect(screen.getByText('Open Source. Made Fun.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /how points work/i })).toHaveAttribute('href', '/how-it-works')
  expect(screen.getAllByRole('link', { name: /Start with GitHub/ })[0]).toHaveAttribute('href', '/login')
})

test('does not show server status to visitors', () => {
  renderHome()
  expect(screen.queryByText(/database/i)).not.toBeInTheDocument()
})

test('picking a level on the ladder shows what each difficulty pays', () => {
  renderHome()
  expect(screen.getByRole('button', { name: /Rookie/ })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: /Explorer/ }))
  expect(screen.getByRole('button', { name: /Explorer/ })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText('Reached at 100 XP')).toBeInTheDocument()
  expect(screen.getByText(/for a Hard task/).parentElement).toHaveTextContent('70 XP')
})

test('the feature showcase switches previews', () => {
  renderHome()
  fireEvent.click(screen.getByRole('tab', { name: /Competition radar/ }))
  expect(screen.getByRole('tab', { name: /Competition radar/ })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('tabpanel', { name: 'Competition radar' })).toHaveTextContent('No open pull requests')
})

test('teases the plans and links to the comparison', () => {
  renderHome()
  expect(screen.getByRole('heading', { name: /Free to start/ })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Compare plans' })).toHaveAttribute('href', '/plans')
})

test('the resume export is shown in Markdown only: no LaTeX on the public pages', () => {
  renderHome()
  fireEvent.click(screen.getByRole('tab', { name: /Resume export/ }))
  expect(screen.getByText('resume.md')).toBeInTheDocument()
  expect(screen.queryByText(/LaTeX/)).not.toBeInTheDocument()
})
