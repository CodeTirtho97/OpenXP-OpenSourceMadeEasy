import type { ControlData } from '../types/admin'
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

export const logout = () => apiFetch<{ ok: true }>('/api/auth/logout', { method: 'POST', json: {} })

export const updateMe = (patch: { preferredLangs?: string[]; preferredTech?: string[]; preferredWork?: string[]; weeklyGoal?: number; onboardingDismissed?: boolean }) =>
  apiFetch<Me>('/api/me', { method: 'PATCH', json: patch })

export const deleteAccount = (confirm: string) => apiFetch<{ ok: true }>('/api/me', { method: 'DELETE', json: { confirm } })

/** How many other devices/browsers are signed in, and signing them out (this one stays). */
export const fetchOtherSessions = () => apiFetch<{ others: number }>('/api/me/sessions')
export const signOutOtherSessions = () => apiFetch<{ ended: number }>('/api/me/sessions/others', { method: 'DELETE' })
/** A download link for everything stored about the player (JSON). */
export const EXPORT_URL = '/api/me/export'

export const fetchPlan = () => apiFetch<PlanInfo>('/api/plan')

export const fetchAdminUsers = () => apiFetch<{ users: AdminUser[] }>('/api/admin/users')
/** The control center. `fresh` asks the server to check again (it reuses data under 10 s old). */
export const fetchControl = (fresh = false) => apiFetch<ControlData>(`/api/admin/control${fresh ? '?fresh=1' : ''}`)

export const setUserPlan = (githubId: number, body: { plan: 'free' | 'pro'; expiresAt?: string | null }) =>
  apiFetch<{ plan: string }>(`/api/admin/users/${githubId}/plan`, { method: 'POST', json: body })
