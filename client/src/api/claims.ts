import type { ClaimState, ClaimsList } from '../types/claims'
import { apiFetch } from './client'

export const fetchClaims = () => apiFetch<ClaimsList>('/api/claims')

/** COMMENTED = "I'm going for it"; WATCHING = save for later. */
export const createClaim = (issueId: string, state: 'COMMENTED' | 'WATCHING') =>
  apiFetch<{ id: string; state: ClaimState }>('/api/claims', { method: 'POST', json: { issueId, state } })

export const moveClaim = (id: string, state: ClaimState) => apiFetch<{ id: string; state: ClaimState }>(`/api/claims/${id}`, { method: 'PATCH', json: { state } })

export const deleteClaim = (id: string) => apiFetch<{ ok: true }>(`/api/claims/${id}`, { method: 'DELETE' })

/** Looks on GitHub for proof of each step (your comment, the go-ahead, your PR). Skips recent checks unless forced. */
export const checkClaims = (force = false) => apiFetch<{ checked: number; moved: number }>('/api/claims/check', { method: 'POST', json: { force } })
