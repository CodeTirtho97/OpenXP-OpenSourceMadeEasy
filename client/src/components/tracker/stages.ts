import type { ComponentType } from 'react'
import { Bookmark, Eye, GitPullRequest, Hand, MessageSquare, type LucideProps } from 'lucide-react'
import type { Claim, ClaimState } from '../../types/claims'

/** The steps of a race, in order. The merge (finish) comes after the last one. */
export const STEPS: { id: 'saved' | 'asked' | 'goAhead' | 'pr' | 'review'; label: string; icon: ComponentType<LucideProps> }[] = [
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'asked', label: 'Asked', icon: MessageSquare },
  { id: 'goAhead', label: 'Go-ahead', icon: Hand },
  { id: 'pr', label: 'PR open', icon: GitPullRequest },
  { id: 'review', label: 'Review', icon: Eye },
]
export const FINISH = STEPS.length

/**
 * How a step was completed:
 * - proved: GitHub shows it (with a link where there is one)
 * - marked: you marked it yourself (for things GitHub can't see, like a yes on Discord)
 * - skipped: not needed (e.g. you were assigned without asking)
 * - null: not done yet
 */
export type StepDone = { how: 'proved' | 'marked' | 'skipped'; text: string; at?: string | null; url?: string } | null

const RANK: Record<ClaimState, number> = { WATCHING: 0, COMMENTED: 1, ASSIGNED: 2, PR_OPEN: 3, CHANGES_REQUESTED: 3, MERGED: 5, CLOSED: -1 }

/** Who put the claim in this state most recently ('claim' = just the Claim button, which proves nothing). */
const lastBy = (claim: Claim, state: ClaimState) => claim.history.filter((h) => h.state === state).at(-1)?.by

/** Each step's status, from the GitHub evidence first, then from what you marked by hand. */
export function steps(claim: Claim): StepDone[] {
  const ev = claim.evidence ?? null
  const rank = RANK[claim.state]
  const pr = ev?.pr ?? null
  const hasPr = Boolean(pr || claim.pr)
  const saved: StepDone = { how: 'proved', text: 'Saved', at: claim.createdAt }

  const asked: StepDone = ev?.asked
    ? { how: 'proved', text: 'You commented', at: ev.asked.at, url: ev.asked.url }
    : ev?.goAhead?.kind === 'assigned' || hasPr
      ? { how: 'skipped', text: ev?.goAhead ? 'Assigned without asking' : 'Went straight to a PR' }
      : rank > 1 || (rank === 1 && lastBy(claim, 'COMMENTED') === 'you')
        ? { how: 'marked', text: 'Marked by you' }
        : null

  const goAhead: StepDone = ev?.goAhead
    ? ev.goAhead.kind === 'assigned'
      ? { how: 'proved', text: 'Assigned to you', at: ev.goAhead.at, url: claim.issue.url }
      : { how: 'proved', text: `@${ev.goAhead.by} replied`, at: ev.goAhead.at, url: ev.goAhead.url }
    : hasPr
      ? { how: 'skipped', text: 'Went straight to a PR' }
      : rank >= 2
        ? { how: 'marked', text: 'Marked by you' }
        : null

  const prUrl = pr?.url ?? claim.pr?.url
  const prNumber = pr?.number ?? claim.pr?.number
  const prStep: StepDone = hasPr ? { how: 'proved', text: `PR #${prNumber}`, url: prUrl } : null

  const review = pr?.review ?? (claim.pr?.reviewState as 'APPROVED' | 'CHANGES_REQUESTED' | null | undefined) ?? null
  const reviewStep: StepDone = review === 'APPROVED' || claim.state === 'MERGED' ? { how: 'proved', text: 'Approved', url: prUrl } : null

  return [saved, asked, goAhead, prStep, reviewStep]
}

/** Where the player's token sits: the first step not done yet (FINISH when every step is done). */
export function current(done: StepDone[]): number {
  const i = done.findIndex((d) => d === null)
  return i === -1 ? FINISH : i
}

/** Changes asked on the PR: the Review step turns amber. */
export const changesAsked = (claim: Claim) => (claim.evidence?.pr?.review ?? claim.pr?.reviewState) === 'CHANGES_REQUESTED' || claim.state === 'CHANGES_REQUESTED'

/** The PR is merged on GitHub but the XP hasn't been collected by a sync yet. */
export const mergedNotSynced = (claim: Claim) => claim.evidence?.pr?.state === 'MERGED' && claim.state !== 'MERGED'

/** What each step means, how OpenXP knows it's done, and tips for getting it done. */
export const STEP_INFO: Record<(typeof STEPS)[number]['id'], { means: string; checked: string; tips: string[]; markable?: ClaimState }> = {
  saved: {
    means: 'You picked this issue to keep an eye on.',
    checked: 'Done when you save or claim it.',
    tips: ['Read the issue and all its comments', 'Make sure nobody is already working on it', 'Ask once you are ready to start'],
  },
  asked: {
    means: 'You asked the maintainers if you can work on it.',
    checked: 'We look for your comment on the issue.',
    tips: ['Say what you plan to change, in a line or two', 'Ask if anyone else is already on it', 'Read CONTRIBUTING first if the repo has one'],
    markable: 'COMMENTED',
  },
  goAhead: {
    means: 'A maintainer said yes.',
    checked: 'Done when you are assigned, or a maintainer replies after your comment.',
    tips: ['Start reading the code while you wait', 'Most maintainers reply within a few days', 'After a week, a polite follow-up is fine'],
    markable: 'ASSIGNED',
  },
  pr: {
    means: 'Your pull request is open.',
    checked: 'We find your PR when it mentions the issue.',
    tips: ['Write "Fixes #N" in the description', 'Keep the PR small and focused', 'Run the tests before you push'],
  },
  review: {
    means: 'A maintainer reviews your changes.',
    checked: 'We read the review on your PR: approved, or changes asked.',
    tips: ['Reply to every comment, even with "Done"', 'Push fixes to the same branch', 'Ask for a new review when you are ready'],
  },
}

/** What a log entry is about (picks its icon). */
export type LogKind = 'claimed' | 'saved' | 'asked' | 'goAhead' | 'pr' | 'changes' | 'merged' | 'closed'
export type LogEntry = { at: string; kind: LogKind; text: string; source: 'github' | 'you' | 'sync' | 'claim'; url?: string }

const STATE_LOG: Record<ClaimState, { kind: LogKind; text: string }> = {
  WATCHING: { kind: 'saved', text: 'Saved for later' },
  COMMENTED: { kind: 'asked', text: 'Asked to work on it' },
  ASSIGNED: { kind: 'goAhead', text: 'Got the go-ahead' },
  PR_OPEN: { kind: 'pr', text: 'Pull request opened' },
  CHANGES_REQUESTED: { kind: 'changes', text: 'Changes asked on the PR' },
  MERGED: { kind: 'merged', text: 'Merged' },
  CLOSED: { kind: 'closed', text: 'Closed without a merge' },
}

/** Everything that happened on this race, newest first: what GitHub showed, what you marked, and what sync found. */
export function raceLog(claim: Claim): LogEntry[] {
  const out: LogEntry[] = []
  claim.history.forEach((h, i) => {
    const s = STATE_LOG[h.state]
    if (h.by === 'claim' || (i === 0 && !h.by)) out.push({ at: h.at, kind: h.state === 'WATCHING' ? 'saved' : 'claimed', text: h.state === 'WATCHING' ? 'Saved the issue' : 'Claimed the issue', source: 'claim' })
    else if (h.by === 'you') out.push({ at: h.at, kind: s.kind, text: s.text, source: 'you' })
    else if (h.by === 'sync') out.push({ at: h.at, kind: s.kind, text: s.text, source: 'sync' })
    else if (h.by !== 'check') out.push({ at: h.at, kind: s.kind, text: s.text, source: 'you' })
  })
  const ev = claim.evidence
  if (ev?.asked) out.push({ at: ev.asked.at, kind: 'asked', text: 'You commented on the issue', source: 'github', url: ev.asked.url })
  if (ev?.goAhead?.kind === 'reply') out.push({ at: ev.goAhead.at, kind: 'goAhead', text: `@${ev.goAhead.by} replied`, source: 'github', url: ev.goAhead.url })
  if (ev?.goAhead?.kind === 'assigned' && ev.goAhead.at) out.push({ at: ev.goAhead.at, kind: 'goAhead', text: 'You were assigned', source: 'github', url: claim.issue.url })
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

export type Hazard = { tone: 'danger' | 'warn' | 'muted'; text: string }

/** Things that could stop this race. */
export function hazards(claim: Claim): Hazard[] {
  const out: Hazard[] = []
  const live = claim.live
  const closed = claim.evidence ? !claim.evidence.issueOpen : live?.state === 'closed'
  if (closed && !mergedNotSynced(claim)) out.push({ tone: 'danger', text: 'The issue was closed.' })
  else if (!live && !claim.evidence) out.push({ tone: 'muted', text: 'Gone from search results. The link still works.' })
  else if (live && live.linkedPrAttempts > 0 && !claim.evidence?.pr && !claim.pr) out.push({ tone: 'warn', text: 'Someone else opened a PR.' })
  if (claim.pr && claim.pr.closesIssue === false && claim.state !== 'MERGED') out.push({ tone: 'warn', text: `Write "Fixes #${claim.issue.number}" in your PR so the issue closes when it merges.` })
  return out
}

/** Whole days since an ISO date. */
export const daysSince = (iso: string | null | undefined, now = Date.now()) => (iso ? Math.floor((now - Date.parse(iso)) / 86_400_000) : 0)

/** Days without a reply after asking, before we suggest a follow-up. */
const NUDGE_DAYS = 7

/** The one-line headline for the step you're on. */
export function headline(claim: Claim, done: StepDone[], at: number): { text: string; tone: 'fg' | 'warn' | 'success' } {
  if (at === 1) return { text: claim.state === 'WATCHING' ? 'Saved. Ask when you are ready.' : claim.evidence ? "We haven't found your comment yet." : 'Ask to work on it.', tone: 'fg' }
  if (at === 2) {
    const waited = daysSince(done[1]?.at ?? claim.history.find((h) => h.state === 'COMMENTED')?.at)
    return waited >= NUDGE_DAYS ? { text: `No reply for ${waited} days. A follow-up is fine now.`, tone: 'warn' } : { text: 'Waiting for the go-ahead.', tone: 'fg' }
  }
  if (at === 3) return { text: "You're good to go. Open a pull request.", tone: 'fg' }
  if (at === 4) return changesAsked(claim) ? { text: 'Changes asked. Update your PR.', tone: 'warn' } : { text: 'Waiting for review.', tone: 'fg' }
  return { text: mergedNotSynced(claim) ? 'Merged! Sync now to collect your XP.' : 'Approved. Waiting for the merge.', tone: 'success' }
}

// ---- Step status words (shared with the lane) ---------------------------------------------------------

const STATUS = {
  proved: 'Proved on GitHub',
  marked: 'Marked by you',
  skipped: 'Not needed',
  here: 'Up next',
  todo: 'Not yet',
}
/** A step's status: proved, marked or skipped if done; else up next or not yet. */
export const statusOf = (d: StepDone, here: boolean): keyof typeof STATUS => (d ? d.how : here ? 'here' : 'todo')
/** The words shown for a step status. */
export const STATUS_TEXT = (k: keyof typeof STATUS) => STATUS[k]
