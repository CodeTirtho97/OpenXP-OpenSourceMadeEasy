import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import PriceTag from './PriceTag'
import { levelsFixture } from '../../test-fixtures'

test.each([
  ['L1 Easy', 'PR to a practice repo', 'Level 1 · Rookie', '10'],
  ['L2 Medium', 'Add a unit test', 'Level 2 · Explorer', '40'],
  ['L3 Hard', 'Fix an unlabelled bug', 'Level 3 · Fixer', '120'],
])('%s: the issue, its tags and its base XP come from the config', (tab, title, level, xp) => {
  render(<PriceTag config={levelsFixture} />)
  fireEvent.click(screen.getByRole('tab', { name: tab }))
  const panel = screen.getByRole('tabpanel', { name: tab })
  expect(within(panel).getByText(title)).toBeInTheDocument()
  expect(within(panel).getByText(level)).toBeInTheDocument()
  expect(screen.getByTestId('price-base')).toHaveTextContent(xp)
  // The same number is lit in the price list
  const lit = screen.getByRole('table').querySelectorAll('.bg-xp')
  expect(lit).toHaveLength(1)
  expect(lit[0]).toHaveTextContent(xp)
})

test('the price list has every difficulty for the first levels, and links to how levels are decided', () => {
  render(<PriceTag config={levelsFixture} />)
  const table = screen.getByRole('table', { name: 'Base XP by level and difficulty' })
  for (const v of ['10', '20', '40', '70', '50', '80']) expect(within(table).getAllByText(v).length).toBeGreaterThan(0)
  expect(screen.getByRole('link', { name: /How is an issue's level decided/ })).toHaveAttribute('href', '#guides')
})

test('with 7 levels, the list shows L1–L3, a gap, then the top level', () => {
  const names = ['Rookie', 'Explorer', 'Fixer', 'Builder', 'Specialist', 'Architect', 'Expert']
  const levels = names.map((name, i) => ({ level: i + 1, name, minPoints: i * 100, points: { EASY: (i + 1) * 10, MEDIUM: (i + 1) * 20, HARD: (i + 1) * 40 } }))
  render(<PriceTag config={{ ...levelsFixture, levels: { ...levelsFixture.levels, levels } }} />)
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1) // skip the header
  expect(rows.map((r) => r.textContent?.match(/^L\d/)?.[0] ?? (r.getAttribute('aria-label') ?? ''))).toEqual(['L1', 'L2', 'L3', '3 more levels', 'L7'])
})
