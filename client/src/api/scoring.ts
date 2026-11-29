import type { ClassifyRequest, ClassifyResponse, LevelsResponse, PreviewRequest, PreviewResponse } from '../types/scoring'
import type { PlanLimits } from '../types/user'

/** Runs the real issue classifier on example input (public, pure). */
export async function previewClassify(body: ClassifyRequest): Promise<ClassifyResponse> {
  const res = await fetch('/api/classify/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error(`Could not classify (${res.status})`)
  return res.json()
}

/** What Free and Pro include (public). null = unlimited. */
export async function fetchPlans(): Promise<{ free: PlanLimits; pro: PlanLimits; /** Where Pro requests go (PRO_REQUEST_EMAIL); null = not open yet */ requestEmail: string | null }> {
  const res = await fetch('/api/config/plans')
  if (!res.ok) throw new Error(`Could not load plans (${res.status})`)
  return res.json()
}

/** The level ladder (names and XP needed), public. */
export async function fetchLevels(): Promise<LevelsResponse> {
  const res = await fetch('/api/config/levels')
  if (!res.ok) throw new Error(`Could not load levels (${res.status})`)
  return res.json()
}

/** Asks the server what an example contribution would score (How it works page). */
export async function previewPoints(body: PreviewRequest): Promise<PreviewResponse> {
  const res = await fetch('/api/points/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Could not calculate points (${res.status})`)
  return res.json()
}
