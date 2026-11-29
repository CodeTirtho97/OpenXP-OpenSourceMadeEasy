import { QueryClient } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { isSignInSyncRunning } from './useDashboardLive'
import { isNewAccount } from './useVisit'
import { OVERVIEW_KEYS, refreshOverview } from '../utils/liveSync'
import { weekDates } from '../components/dashboard/weekDates'

const NOW = Date.parse('2026-11-28T12:00:00Z')
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString()
const MIN = 60_000
const HOUR = 60 * MIN

test('a new account is one created at its latest sign-in, in the last few days', () => {
  expect(isNewAccount({ createdAt: iso(MIN), lastLoginAt: iso(MIN) }, NOW)).toBe(true)
  expect(isNewAccount({ createdAt: iso(HOUR), lastLoginAt: null }, NOW)).toBe(true)
  // Signed in again later: returning
  expect(isNewAccount({ createdAt: iso(48 * HOUR), lastLoginAt: iso(MIN) }, NOW)).toBe(false)
  // Signed up long ago and never signed in again (session cookie): not new any more
  expect(isNewAccount({ createdAt: iso(10 * 24 * HOUR), lastLoginAt: iso(10 * 24 * HOUR) }, NOW)).toBe(false)
})

test('the sign-in sync counts as running only right after a sign-in that triggers one', () => {
  expect(isSignInSyncRunning({ lastLoginAt: iso(10_000), lastPrSyncAt: null }, NOW)).toBe(true)
  expect(isSignInSyncRunning({ lastLoginAt: iso(10_000), lastPrSyncAt: iso(10 * HOUR) }, NOW)).toBe(true)
  // Finished
  expect(isSignInSyncRunning({ lastLoginAt: iso(10_000), lastPrSyncAt: iso(1_000) }, NOW)).toBe(false)
  // Skipped by the server: synced under 6 hours before sign-in
  expect(isSignInSyncRunning({ lastLoginAt: iso(10_000), lastPrSyncAt: iso(HOUR) }, NOW)).toBe(false)
  // Gave up waiting
  expect(isSignInSyncRunning({ lastLoginAt: iso(5 * MIN), lastPrSyncAt: null }, NOW)).toBe(false)
})

test('a change refreshes every overview query', () => {
  const client = new QueryClient()
  const spy = vi.spyOn(client, 'invalidateQueries')
  refreshOverview(client)
  expect(spy.mock.calls.map(([f]) => f?.queryKey)).toEqual(OVERVIEW_KEYS.map((k) => [k]))
  expect(OVERVIEW_KEYS).toEqual(expect.arrayContaining(['me', 'suggestions', 'progress', 'prs', 'claims', 'plan']))
})

test('the week runs Monday to Sunday', () => {
  expect(weekDates('2026-11-23T00:00:00Z')).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'])
  // Without a start from the server: the Monday of this (UTC) week
  expect(weekDates(undefined, NOW)[0]).toBe('2026-11-23')
})
