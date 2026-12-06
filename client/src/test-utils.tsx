import type { ReactElement } from 'react'
import { render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import type { AdminUser, Me, PlanInfo } from './types/user'
import type { FeedIssue, FeedResponse } from './types/feed'
import type { Resources } from './types/resources'

export const meFixture: Me = {
  id: 'u1',
  githubId: 101,
  login: 'alice',
  avatarUrl: 'https://avatars.example/alice.png',
  plan: 'free',
  isAdmin: false,
  planExpiresAt: null,
  preferredLangs: ['Java'],
  weeklyGoal: 1,
  totalPoints: 40,
  level: 1,
  progress: { level: 1, name: 'Rookie', nextLevel: 2, nextName: 'Explorer', pointsNeeded: 60, percent: 40 },
  createdAt: '2026-11-01T00:00:00Z',
  lastLoginAt: '2026-11-27T00:00:00Z',
}

export const planFixture: PlanInfo = {
  plan: 'free',
  limits: {
    freshFetchesPerDay: 10,
    maxLanguagesPerSearch: 2,
    maxActiveClaims: 5,
    maxSavedPresets: 0,
    maxWatchedRepos: 3,
    prSyncsPerDay: 3,
    gsocRefreshesPerDay: 1,
    resumeFormats: ['md', 'tex'],
    apiRequestsPerMinute: 60,
  },
  usage: { freshFetches: 3, prSyncs: 0, gsocRefreshes: 0 },
  resetsAt: '2026-11-28T00:00:00Z',
}

export const adminUserFixture = (over: Partial<AdminUser> = {}): AdminUser => ({
  githubId: 101,
  login: 'alice',
  avatarUrl: '',
  plan: 'free',
  storedPlan: 'free',
  planExpiresAt: null,
  level: 1,
  totalPoints: 40,
  createdAt: '2026-11-01T00:00:00Z',
  lastLoginAt: null,
  lastPrSyncAt: null,
  githubAccessOk: true,
  merges: 0,
  openClaims: 0,
  usageToday: { freshFetches: 2, prSyncs: 0, gsocRefreshes: 0 },
  ...over,
})

type Reply = { status?: number; body?: unknown }
type Route = Reply | ((body: unknown) => Reply)

/**
 * Stubs fetch with a tiny router. Keys are "GET /api/me" style (method optional for GET); a trailing * matches a prefix.
 * Returns the mock so tests can inspect calls.
 */
export function mockApi(routes: Record<string, Route>) {
  const fn = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = (init.method ?? 'GET').toUpperCase()
    const full = `${method} ${url}`
    const prefix = Object.keys(routes).find((k) => k.endsWith('*') && full.startsWith((k.includes(' ') ? k : `GET ${k}`).slice(0, -1)))
    const route = routes[`${method} ${url}`] ?? (method === 'GET' ? routes[url] : undefined) ?? (prefix ? routes[prefix] : undefined)
    if (!route) return { ok: false, status: 404, json: async () => ({ code: 'NOT_FOUND', error: `unmocked ${method} ${url}` }) }
    const reply = typeof route === 'function' ? route(init.body ? JSON.parse(String(init.body)) : undefined) : route
    const status = reply.status ?? 200
    return { ok: status < 400, status, json: async () => reply.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

export const signedIn = (me: Me = meFixture) => ({ '/api/me': { body: me }, '/api/plan': { body: planFixture } })
export const signedOut = { '/api/me': { status: 401, body: { code: 'UNAUTHENTICATED' } } }

export function renderWithProviders(ui: ReactElement, { route = '/' }: { route?: string } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </QueryClientProvider>,
    ),
  }
}

export const feedIssue = (n: number, over: Partial<FeedIssue> = {}, repo: Partial<FeedIssue['repo']> = {}): FeedIssue => ({
  id: `i${n}`,
  repoId: 'r1',
  number: n,
  title: `Fix bug number ${n}`,
  url: `https://github.com/acme/app/issues/${n}`,
  labels: ['good-first-issue'],
  level: 2,
  tier: 'EASY',
  basePoints: 20,
  effectivePoints: 20,
  multiplier: 1,
  belowLevel: false,
  difficultySource: 'AUTO',
  isDocsOnly: false,
  locked: false,
  unlocksAt: null,
  fit: 0.8,
  whyChips: ['Java match', 'no competition'],
  commentsCount: 1,
  claimComments: 0,
  linkedPrAttempts: 0,
  isAssigned: false,
  reactionsCount: 0,
  authorAssociation: null,
  milestone: null,
  createdAtGh: new Date(Date.now() - 2 * 86_400_000).toISOString(),
  lastCheckedAt: new Date(Date.now() - 3_600_000).toISOString(),
  ...over,
  repo: {
    fullName: 'acme/app',
    url: 'https://github.com/acme/app',
    stars: 1234,
    forks: 56,
    license: 'MIT',
    primaryLanguage: 'Java',
    topLanguages: ['Java'],
    detectedTech: ['spring'],
    pushedAt: new Date(Date.now() - 86_400_000).toISOString(),
    health: 77,
    mergeRate: 0.65,
    medianReplyHours: 30,
    hasContributing: true,
    hasCoc: false,
    hasCi: true,
    aiPolicy: 'NONE',
    isPractice: false,
    contributingUrl: 'https://github.com/acme/app/blob/main/CONTRIBUTING.md',
    about: { description: 'A small app for testing', contributorsCount: 42, openIssuesCount: 7, topics: ['cli'], homepage: 'https://acme.dev', createdAtGh: '2019-05-01T00:00:00Z' },
    ...repo,
  },
})

export const feedResponse = (issues: FeedIssue[], over: Partial<FeedResponse> = {}): FeedResponse => ({
  issues,
  total: issues.length,
  page: 1,
  size: 20,
  userLevel: 2,
  truncated: false,
  minHealth: 30,
  lowHealthHidden: 0,
  widenSuggestions: [],
  facets: { labels: [{ value: 'bug', count: 3 }, { value: 'docs', count: 1 }], licenses: [{ value: 'MIT', count: 4 }], tech: [], languages: [{ value: 'Java', count: 4 }] },
  ...over,
})

export const resourcesFixture: Resources = {
  learning: [
    { title: 'How to Contribute to Open Source', url: 'https://opensource.guide/how-to-contribute/', tag: 'start-here' },
    { title: 'Learn Git Branching', url: 'https://learngitbranching.js.org/', tag: 'git' },
    { title: 'First Contributions', url: 'https://github.com/firstcontributions/first-contributions', tag: 'practice' },
  ],
  programs: [{ name: 'Google Summer of Code', url: 'https://summerofcode.withgoogle.com/', who: 'Students or beginners, 18+', window: 'March (verify yearly)', notes: 'Watch the GSoC beginner meter.' }],
  templates: [
    { id: 'ask-to-work', title: 'Asking to work on an issue', when: 'Before you start.', text: "Hi! I'd like to work on this. My plan: {approach}." },
    { id: 'pr-description', title: 'Pull request description', when: 'In your PR.', text: '**Why:** Fixes #{issue}' },
  ],
}
