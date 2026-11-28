import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, test, vi } from 'vitest'
import XpModifiers from './XpModifiers'
import { levelsFixture } from '../../test-fixtures'
import type { PreviewRequest } from '../../types/scoring'

afterEach(() => vi.unstubAllGlobals())

/** A fake server with the real rules for the base PR (L3 Medium = 80 XP at 1,000★). */
function points(r: PreviewRequest): number {
  if (r.docsOnly && r.userLevel > 2) return 0
  const base = 80
  const mult = r.stars < 100 ? 0.5 : r.stars >= 5000 ? 1.5 : 1
  const below = r.issueLevel < r.userLevel ? 0.5 : 1
  return base * mult * below + (r.firstInOrg ? 25 : 0) + (r.mergedInRepo === 1 ? base : 0)
}

function setup() {
  const fetchMock = vi.fn(async (_u: string, init: RequestInit) => {
    const p = points(JSON.parse(String(init.body)) as PreviewRequest)
    return { ok: true, json: async () => ({ points: p, breakdown: { base: 80, multiplier: 1, belowLevel: false, belowLevelFactor: 1, bonuses: [], capsApplied: [] } }) }
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <XpModifiers config={levelsFixture} />
    </QueryClientProvider>,
  )
  return fetchMock
}

test.each([
  ['Popular repo', '×1.5', '120', 'Power-up'],
  ['First PR in a new org', '+25', '105', 'Power-up'],
  ['Second PR in the same repo', '+ base', '160', 'Power-up'],
  ['Tiny repo', '×0.5', '40', 'Penalty'],
  ['Below your level', '×0.5', '40', 'Penalty'],
  ['Docs-only after Level 2', '→ 0', '0', 'Penalty'],
])('%s (%s): the same 80 XP PR becomes %s XP', async (name, effect, after, kind) => {
  setup()
  const button = screen.getByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) })
  expect(button).toHaveTextContent(effect) // effect labels come from the config
  fireEvent.click(button)
  expect(button).toHaveAttribute('aria-pressed', 'true')
  await waitFor(() => expect(screen.getByTestId('mod-base')).toHaveTextContent('80'))
  await waitFor(() => expect(screen.getByTestId('mod-after')).toHaveTextContent(`${after}XP`))
  expect(screen.getByText(new RegExp(`${kind}: ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))).toBeInTheDocument()
})
