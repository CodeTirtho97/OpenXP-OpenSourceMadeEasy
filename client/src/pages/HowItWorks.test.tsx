import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import HowItWorks from './HowItWorks'
import { levelsFixture } from '../test-fixtures'
import type { ClassifyRequest, PreviewRequest } from '../types/scoring'

afterEach(() => vi.unstubAllGlobals())

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <HowItWorks />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const breakdown = (base: number, caps: string[] = []) => ({ base, multiplier: 1, belowLevel: false, belowLevelFactor: 1, bonuses: [], capsApplied: caps })

/** A fake server: practice PRs score 10, docs-only PRs 0 (with the cap), everything else 40. */
function stubFetch() {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/config/levels') return { ok: true, json: async () => levelsFixture }
    const body = init?.body ? JSON.parse(String(init.body)) : {}
    if (url === '/api/classify/preview') {
      const req = body as ClassifyRequest
      const maintainer = req.labels.includes('size/S')
      return {
        ok: true,
        json: async () => ({ labels: req.labels, parts: { labels: 45, text: 30, discussion: 24, repoSize: 60 }, complexity: 41.1, score: 20, slot: 4, level: 2, tier: maintainer ? 'EASY' : 'MEDIUM', source: maintainer ? 'MAINTAINER' : 'AUTO', isDocsOnly: false, basePoints: 40 }),
      }
    }
    const req = body as PreviewRequest
    if (req.isPractice) return { ok: true, json: async () => ({ points: 10, breakdown: breakdown(10) }) }
    if (req.docsOnly && req.userLevel > 2) return { ok: true, json: async () => ({ points: 0, breakdown: breakdown(80, ['DOCS_ONLY_ABOVE_LEVEL_2']) }) }
    return { ok: true, json: async () => ({ points: 40, breakdown: breakdown(40) }) }
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

test('the hero puts "Earn XP." on its own line, next to the game loop', async () => {
  stubFetch()
  renderPage()
  const h1 = screen.getByRole('heading', { level: 1 })
  expect(h1).toHaveTextContent('Get a PR merged.Earn XP.')
  expect(within(h1).getByText('Earn XP.')).toHaveClass('block')
  for (const stop of ['Pick an issue', 'Open a PR', 'Merged', 'Level up']) expect(screen.getAllByText(stop).length).toBeGreaterThan(0)
})

test('power-ups and penalties: one PR, one change at a time, scored by the server, with the reason', async () => {
  const fetchMock = stubFetch()
  renderPage()
  const section = (await screen.findByRole('heading', { name: 'What changes the number' })).closest('section')!
  // Starts with the first power-up applied, and explains it
  expect(within(section).getByRole('button', { name: /^Popular repo/ })).toHaveAttribute('aria-pressed', 'true')
  expect(within(section).getByText(/bigger reviews and higher standards/)).toBeInTheDocument()
  // The base PR and every variant went to the real scoring endpoint
  const bodies = fetchMock.mock.calls.filter(([u]) => u === '/api/points/preview').map(([, i]) => JSON.parse(String(i!.body)) as PreviewRequest)
  expect(bodies.some((b) => b.stars === 1000 && !b.docsOnly && !b.firstInOrg)).toBe(true) // the base
  expect(bodies.some((b) => b.stars === 8000)).toBe(true)
  // A penalty: docs-only past Level 2 → 0 XP (the fake server applies that cap)
  fireEvent.click(within(section).getByRole('button', { name: /^Docs-only after Level 2/ }))
  await waitFor(() => expect(within(section).getByTestId('mod-after')).toHaveTextContent('0XP'))
  expect(within(section).getByText(/Docs-only PRs stop earning once you pass Level 2/)).toBeInTheDocument()
})

test('the level path shows one level at a time; any level can be picked on the bar', async () => {
  stubFetch()
  renderPage()
  // Starts on the first level (motion is off in tests, so nothing autoplays)
  const rookie = (await screen.findByRole('heading', { name: 'Rookie', level: 3 })).closest('article')!
  expect(within(rookie).getByText(/plus Level 2 Easy issues from day one/)).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Explorer', level: 3 })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Explorer, level 2' }))
  expect(screen.getByRole('button', { name: 'Explorer, level 2' })).toHaveAttribute('aria-pressed', 'true')
  const explorer = screen.getByRole('heading', { name: 'Explorer', level: 3 }).closest('article')!
  expect(within(explorer).getByText('Unlocks at 100 XP')).toBeInTheDocument()
  expect(within(explorer).getByText('20 XP')).toBeInTheDocument() // easy
  expect(within(explorer).getByText('70 XP')).toBeInTheDocument() // hard
  expect(within(explorer).getByText(/About 5 Medium merges/)).toBeInTheDocument() // (300 - 100) / 40
  expect(within(explorer).getByText('Add a unit test')).toBeInTheDocument() // example task
})

/** Opens one of the field guides; returns the drawer. */
async function openGuide(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Open guide: ${name}` }))
  return screen.getByRole('dialog', { name })
}
const goToPage = (drawer: HTMLElement, n: number) => fireEvent.click(within(drawer).getByRole('tab', { name: new RegExp(`^Page ${n}:`) }))

test('newcomers get the simple version first; the details wait in guides', async () => {
  const fetchMock = stubFetch()
  renderPage()
  expect(screen.getByRole('heading', { level: 1, name: /Get a PR merged/ })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: "Three things to know. That's it." })).toBeInTheDocument()
  expect(screen.getByText('No maths needed.')).toBeInTheDocument()
  await screen.findByRole('heading', { name: 'Want the details?' })
  for (const name of ['How issues are rated', 'The rulebook', 'Run your own numbers']) expect(screen.getByRole('button', { name: `Open guide: ${name}` })).toBeInTheDocument()
  expect(screen.getAllByText('5 short pages')).toHaveLength(2)
  // Nothing inside a guide renders or loads until it's opened
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(fetchMock.mock.calls.some(([u]) => u === '/api/classify/preview')).toBe(false)
})

test('a guide shows one page at a time: Next, Back, dots, arrow keys, Escape', async () => {
  stubFetch()
  renderPage()
  const drawer = await openGuide('How issues are rated')
  expect(within(drawer).getByRole('heading', { name: 'It starts with public GitHub data' })).toBeInTheDocument()
  expect(within(drawer).getByText('Page 1 of 5')).toBeInTheDocument()
  fireEvent.click(within(drawer).getByRole('button', { name: /Next/ }))
  expect(within(drawer).getByRole('heading', { name: 'Four signals make a difficulty score' })).toBeInTheDocument()
  expect(within(drawer).queryByRole('heading', { name: 'It starts with public GitHub data' })).not.toBeInTheDocument()
  fireEvent.keyDown(document, { key: 'ArrowRight' })
  expect(within(drawer).getByText('Page 3 of 5')).toBeInTheDocument()
  fireEvent.click(within(drawer).getByRole('button', { name: /Back/ }))
  expect(within(drawer).getByText('Page 2 of 5')).toBeInTheDocument()
  goToPage(drawer, 5)
  expect(within(drawer).getByRole('heading', { name: 'Only healthy repos make the cut' })).toBeInTheDocument()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('explains how an issue is rated, using the real classifier', async () => {
  const fetchMock = stubFetch()
  renderPage()
  const drawer = await openGuide('How issues are rated')
  goToPage(drawer, 3)
  const panel = await within(drawer).findByRole('tabpanel', { name: 'Fix typo in the installation guide' })
  expect(await within(panel).findByText('41.1')).toBeInTheDocument()
  expect(within(panel).getByText('L2 Explorer')).toBeInTheDocument()
  expect(within(panel).getByText('40 base XP')).toBeInTheDocument()
  fireEvent.click(within(drawer).getByRole('tab', { name: /Add an --output flag/ }))
  expect(await within(drawer).findByText(/A maintainer size label set the difficulty/)).toBeInTheDocument()
  expect(fetchMock.mock.calls.some(([u, i]) => u === '/api/classify/preview' && String(i?.body).includes('size/S'))).toBe(true)
})

test('the rulebook: clicking a part of the formula opens its line in the config', async () => {
  stubFetch()
  renderPage()
  const drawer = await openGuide('The rulebook')
  const formula = within(drawer).getByRole('region', { name: 'The formula' })
  fireEvent.click(within(formula).getByRole('button', { name: /repo size/ }))
  expect(within(drawer).getByRole('heading', { name: 'Straight from the config' })).toBeInTheDocument()
  expect(within(drawer).getByRole('button', { name: /repoMultipliers/ })).toHaveAttribute('aria-pressed', 'true')
  expect(within(drawer).getByText('under 100★ ×0.5')).toBeInTheDocument()
  // Pointing at another line explains it
  fireEvent.mouseEnter(within(drawer).getByRole('button', { name: /bonusFirstPrInNewOrg/ }))
  expect(within(drawer).getByRole('heading', { name: '+25 XP for a new organisation' })).toBeInTheDocument()
})

test('the rulebook pages: repo size, bonuses and limits with live numbers', async () => {
  stubFetch()
  renderPage()
  const drawer = await openGuide('The rulebook')
  goToPage(drawer, 2)
  expect(within(drawer).getByText('5,000★ and up')).toBeInTheDocument()
  expect(within(drawer).getByText('×1.5')).toBeInTheDocument()
  goToPage(drawer, 3)
  expect(within(drawer).getByText('+25 XP')).toBeInTheDocument()
  goToPage(drawer, 4)
  expect(within(drawer).getByText(/after 3 PRs in the same repo/)).toBeInTheDocument()
  expect(within(drawer).getByText(/once you pass Level 2/)).toBeInTheDocument()
  fireEvent.click(within(drawer).getByRole('button', { name: /Next/ }))
  fireEvent.click(within(drawer).getByRole('button', { name: /Done/ }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('the XP engine guide calculates with the server', async () => {
  stubFetch()
  renderPage()
  const drawer = await openGuide('Run your own numbers')
  expect(await within(drawer).findByTestId('points')).toHaveTextContent('40')
  fireEvent.click(within(drawer).getByRole('button', { name: 'Close guide' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('shows an error when the rules cannot be loaded', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })))
  renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't load the scoring rules/)
})

test('the guide drawer renders at the document root, outside the animated page', async () => {
  stubFetch()
  const { container } = renderPage()
  const drawer = await openGuide('The rulebook')
  // Inside the page, an animated ancestor would become the frame for "fixed" and stretch the drawer
  expect(container.contains(drawer)).toBe(false)
  expect(document.body.contains(drawer)).toBe(true)
})
