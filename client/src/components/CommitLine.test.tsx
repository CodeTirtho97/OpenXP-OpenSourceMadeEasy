import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import CommitLine from './CommitLine'

test('without motion it shows the finished commit and its XP straight away', () => {
  render(<CommitLine />)
  expect(screen.getByLabelText('git commit -m "level up"')).toHaveTextContent('git commit -m "level up"')
  expect(screen.getByText('+XP')).toBeInTheDocument()
})
