import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, test } from 'vitest'
import NotFound from './NotFound'

test('says the page is missing and names the path to check', () => {
  render(
    <MemoryRouter initialEntries={['/no-such-level']}>
      <Routes>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </MemoryRouter>,
  )
  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  expect(screen.getByText('/no-such-level')).toBeInTheDocument()
  expect(screen.getByText(/Check the URL for a typo/)).toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})
