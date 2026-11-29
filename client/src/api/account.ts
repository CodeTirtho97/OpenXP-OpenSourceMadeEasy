import type { ClearResult, ClearTarget, ControlData, StorageOverview } from '../types/admin'
import type { AdminUser, Me, PlanInfo } from '../types/user'
import { ApiError, apiFetch } from './client'

export type MeResult = { user: Me; reason?: undefined } | { user: null; reason?: 'TOKEN_REVOKED' }

/** The signed-in user, or null when signed out (never throws for a 401). */
export async function fetchMe(): Promise<MeResult> {
  try {
    return { user: await apiFetch<Me>('/api/me') }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return { user: null, reason: err.code === 'TOKEN_REVOKED' ? 'TOKEN_REVOKED' : undefined }
    throw err
  }
}

/** Signs out of this browser. */
export const logout = () => apiFetch<{ ok: true }>('/api/auth/logout', { method: 'POST', json: {} })

/** Saves changes to the player's settings (languages, tech, kinds of work, weekly goal, onboarding). */
export const updateMe = (patch: { preferredLangs?: string[]; preferredTech?: string[]; preferredWork?: string[]; weeklyGoal?: number; onboardingDismissed?: boolean }) =>
  apiFetch<Me>('/api/me', { method: 'PATCH', json: patch })

/** Deletes the account and all its data; `confirm` must be the player's GitHub username. */
export const deleteAccount = (confirm: string) => apiFetch<{ ok: true }>('/api/me', { method: 'DELETE', json: { confirm } })

/** How many other devices/browsers are signed in, and signing them out (this one stays). */
export const fetchOtherSessions = () => apiFetch<{ others: number }>('/api/me/sessions')
/** Signs out every other device or browser (this one stays signed in). */
export const signOutOtherSessions = () => apiFetch<{ ended: number }>('/api/me/sessions/others', { method: 'DELETE' })
/** A download link for everything stored about the player (JSON). */
export const EXPORT_URL = '/api/me/export'

/** The player's plan with today's usage and limits. */
export const fetchPlan = () => apiFetch<PlanInfo>('/api/plan')

/** Admin: every player, newest first. */
export const fetchAdminUsers = () => apiFetch<{ users: AdminUser[] }>('/api/admin/users')
/** The control center. `fresh` asks the server to check again (it reuses data under 10 s old). */
export const fetchControl = (fresh = false) => apiFetch<ControlData>(`/api/admin/control${fresh ? '?fresh=1' : ''}`)

/** Admin: gives a player Pro (optionally until a date) or moves them back to Free. */
export const setUserPlan = (githubId: number, body: { plan: 'free' | 'pro'; expiresAt?: string | null }) =>
  apiFetch<{ plan: string }>(`/api/admin/users/${githubId}/plan`, { method: 'POST', json: body })

/** Admin: how much the database holds, by kind of clearable data. */
export const fetchStorage = () => apiFetch<StorageOverview>('/api/admin/storage')
/** Admin: clears the search cache, stored repos and issues, or the incident log (player data is never touched). */
export const clearStorage = (target: ClearTarget) => apiFetch<ClearResult>('/api/admin/storage/clear', { method: 'POST', json: { target } })
