import { useEffect, useState } from 'react'
import type { Me } from '../types/user'

/** What the Dashboard last saw: compared on the next visit to show what changed in between. */
export type Snapshot = { at: string; xp: number; level: number; merged: number | null }

/**
 * - first:      a brand-new account in its first session (account created at this sign-in, nothing seen before)
 * - returning:  seen before on this browser; `baseline` is what it looked like then
 * - new-device: an older account, but nothing stored on this browser (new device or cleared storage)
 */
export type VisitKind = 'first' | 'returning' | 'new-device'
export type Visit = { kind: VisitKind; baseline: Snapshot | null }

const LAST_SEEN = (id: string) => `openxp:last-seen:${id}`
const SESSION = (id: string) => `openxp:session:${id}`
const CELEBRATED = (id: string) => `openxp:celebrated-level:${id}`
const NEW_ACCOUNT_WINDOW_MS = 10 * 60_000
const NEW_ACCOUNT_MAX_AGE_MS = 3 * 86_400_000

function read<T>(store: Storage | undefined, key: string): T | null {
  try {
    const raw = store?.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
function write(store: Storage | undefined, key: string, value: unknown) {
  try {
    store?.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode or storage full: the Dashboard still works, it just can't compare visits
  }
}
const local = () => (typeof window === 'undefined' ? undefined : window.localStorage)
const session = () => (typeof window === 'undefined' ? undefined : window.sessionStorage)

/** The account was created at its latest sign-in (and recently), so this is the player's first session. */
export function isNewAccount(me: Pick<Me, 'createdAt' | 'lastLoginAt'>, now = Date.now()) {
  const created = Date.parse(me.createdAt)
  const login = me.lastLoginAt ? Date.parse(me.lastLoginAt) : NaN
  if (Number.isNaN(created)) return false
  const signedUpAtThisLogin = Number.isNaN(login) || Math.abs(login - created) < NEW_ACCOUNT_WINDOW_MS
  return signedUpAtThisLogin && now - created < NEW_ACCOUNT_MAX_AGE_MS
}

/**
 * Works out whether this is the player's first visit or a return, and what they had last time.
 * The baseline is fixed for the whole browser session, so moving between pages doesn't reset "since your last visit".
 * The latest values are saved as they change, ready for the next session.
 */
export function useVisit(me: Me, merged: number | null): Visit {
  const [visit] = useState<Visit>(() => {
    const kept = read<Visit>(session(), SESSION(me.id))
    if (kept) return kept
    const prev = read<Snapshot>(local(), LAST_SEEN(me.id))
    const v: Visit = prev ? { kind: 'returning', baseline: prev } : { kind: isNewAccount(me) ? 'first' : 'new-device', baseline: null }
    write(session(), SESSION(me.id), v)
    return v
  })

  useEffect(() => {
    const prev = read<Snapshot>(local(), LAST_SEEN(me.id))
    // Keep the last known merge count until the PR list has loaded
    write(local(), LAST_SEEN(me.id), { at: new Date().toISOString(), xp: me.totalPoints, level: me.level, merged: merged ?? prev?.merged ?? null } satisfies Snapshot)
  }, [me.id, me.totalPoints, me.level, merged])

  return visit
}

/** True once per level: the first time the Dashboard shows a level the player hadn't celebrated yet. */
export function claimCelebration(userId: string, level: number): boolean {
  const done = read<number>(local(), CELEBRATED(userId)) ?? 0
  if (level <= done) return false
  write(local(), CELEBRATED(userId), level)
  return true
}

/** Records the current level as already celebrated (a first visit, or a new device, has nothing to celebrate). */
export function markCelebrated(userId: string, level: number) {
  const done = read<number>(local(), CELEBRATED(userId)) ?? 0
  if (level > done) write(local(), CELEBRATED(userId), level)
}
