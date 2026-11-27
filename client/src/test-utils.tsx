import type { ReactElement } from 'react'
import { render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import type { AdminUser, Me, PlanInfo } from './types/user'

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
    prSyncsPerDay: 3,
    gsocRefreshesPerDay: 1,
    resumeFormats: ['md'],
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
