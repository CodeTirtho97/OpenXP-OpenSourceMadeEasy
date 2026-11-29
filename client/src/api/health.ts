export interface Health {
  ok: boolean
  db: 'up' | 'down'
}

/** Server and database status from /api/health. */
export async function fetchHealth(): Promise<Health> {
  const res = await fetch('/api/health')
  if (!res.ok) throw new Error(`health check failed: ${res.status}`)
  return res.json()
}
