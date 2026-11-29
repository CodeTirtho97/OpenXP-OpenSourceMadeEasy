/** The admin control center (GET /api/admin/control, server/src/monitor/control.ts). */
export type CheckStatus = 'ok' | 'warn' | 'down'

export interface SystemCheck {
  id: string
  name: string
  status: CheckStatus
  headline: string
  note: string
  facts: { label: string; value: string }[]
}

/** One UTC day's numbers: a finished day from the daily log, or today so far. */
export interface DayReport {
  day: string
  players: number
  newPlayers: number
  activePlayers: number
  searches: number
  searchesFailed: number
  prSyncs: number
  claims: number
  merges: number
  xpAwarded: number
  errorCount: number
  restarts: number
  downtimeMinutes: number
  dbSizeMb?: number | null
}

export type IncidentKind = 'error' | 'start' | 'downtime' | 'db-down'

export interface Incident {
  id: string
  kind: IncidentKind
  at: string
  message: string
  source: string | null
  detail: string | null
  durationMs: number | null
  from: string | null
}

export interface ControlData {
  generatedAt: string
  /** True when the server reused recent data instead of checking again */
  cached: boolean
  overall: CheckStatus
  checks: SystemCheck[]
  today: DayReport | null
  history: DayReport[]
  incidents: Incident[]
  players: {
    total: number
    active7d: number
    new7d: number
    byLevel: { level: number; name: string; count: number }[]
    byPlan: { free: number; pro: number; admin: number }
  } | null
}

/** What the database holds, for the admin's Save vault (document counts; size in MB when the server can read it). */
export interface StorageOverview {
  usedMb: number | null
  freeTierMb: number
  pct: number | null
  searches: number
  repos: number
  issues: number
  /** Issues players track: kept when repos and issues are cleared */
  trackedIssues: number
  incidents: number
  /** Searches fetching from GitHub right now (clearing searches or repos waits for these) */
  runningSearches: number
}

export type ClearTarget = 'searches' | 'catalog' | 'incidents'

export interface ClearResult {
  target: ClearTarget
  removed: Partial<Record<'searches' | 'issues' | 'repos' | 'incidents', number>>
  storage: StorageOverview
}
