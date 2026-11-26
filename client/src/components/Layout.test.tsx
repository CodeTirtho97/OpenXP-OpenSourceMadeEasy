import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, test } from 'vitest'
import Layout from './Layout'

test('shows the brand, the tagline and the navigation, and highlights the current page', () => {
  render(
    <MemoryRouter initialEntries={['/how-it-works']}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<p>home</p>} />
          <Route path="how-it-works" element={<p>scoring</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
  expect(screen.getByText('OpenXP')).toBeInTheDocument()
  expect(screen.getByText('Open Source. Made Fun.')).toBeInTheDocument()
  expect(screen.getByText('scoring')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'How points work' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
})
