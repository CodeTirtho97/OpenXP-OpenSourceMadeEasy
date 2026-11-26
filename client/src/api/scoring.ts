import type { LevelsResponse, PreviewRequest, PreviewResponse } from '../types/scoring'

export async function fetchLevels(): Promise<LevelsResponse> {
  const res = await fetch('/api/config/levels')
  if (!res.ok) throw new Error(`Could not load levels (${res.status})`)
  return res.json()
}

export async function previewPoints(body: PreviewRequest): Promise<PreviewResponse> {
  const res = await fetch('/api/points/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Could not calculate points (${res.status})`)
  return res.json()
}
