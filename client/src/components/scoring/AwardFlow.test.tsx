import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import AwardFlow from './AwardFlow'
import PointsBreakdownLine from '../PointsBreakdownLine'
import { capText } from './shared'
import { levelsFixture } from '../../test-fixtures'

test('explains how a merge becomes XP in four steps, with the one check that matters', () => {
  render(<AwardFlow />)
  expect(screen.getByRole('heading', { name: 'How do we know you did it?' })).toBeInTheDocument()
  for (const step of ['You sign in with GitHub', 'We find your PRs', 'A maintainer merges it', 'XP lands, once']) expect(screen.getByText(step)).toBeInTheDocument()
  expect(screen.getByText(/Merging your own PR doesn’t count/)).toBeInTheDocument()
  expect(screen.getByText(/paste the commit link in your Tracker/)).toBeInTheDocument()
  // Clicking a step highlights it
  fireEvent.click(screen.getByText('A maintainer merges it'))
  expect(screen.getByText('A maintainer merges it').closest('button')).toHaveAttribute('aria-current', 'step')
})

test('a self-merged PR says why it scored 0', () => {
  expect(capText('SELF_MERGED', levelsFixture.scoring)).toMatch(/merged this PR yourself/)
  render(<PointsBreakdownLine points={0} b={{ base: 40, multiplier: 1, belowLevel: false, belowLevelFactor: 1, bonuses: [], capsApplied: ['SELF_MERGED'] }} />)
  expect(screen.getByText(/0 XP: you merged it yourself/)).toBeInTheDocument()
})
