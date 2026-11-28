import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Bookmark, ChartNoAxesColumn, Check, CircleX, Flag, GitMerge, GitPullRequest, Hand, History, ListChecks, MessageSquare, PenLine, Undo2, X, Zap, type LucideIcon } from 'lucide-react'
import { moveClaim } from '../../api/claims'
import { MANUAL_STATES, type Claim, type ClaimState } from '../../types/claims'
import { TIER_LABEL, type Tier } from '../../types/scoring'
import { cx } from '../../utils/cx'
import { ago, duration } from '../../utils/format'
import UpgradePrompt from '../UpgradePrompt'
import { buttonClass } from '../ui/buttonClass'
import LevelBadge from '../ui/LevelBadge'
import { STEPS, STEP_INFO, current, daysSince, headline, raceLog, steps, type LogEntry, type LogKind, type StepDone } from './stages'

// ---- Stat plate: level | difficulty | XP, as one piece --------------------------------------------------

const TIER: Record<Tier, { cls: string; bars: number }> = {
  EASY: { cls: 'bg-success-soft text-success', bars: 1 },
  MEDIUM: { cls: 'bg-warn-soft text-warn', bars: 2 },
  HARD: { cls: 'bg-danger-soft text-danger', bars: 3 },
}

/** The claim's locked level, its difficulty and (optionally) the XP a merge pays, joined into one plate. */
export function StatPlate({ claim, className, xp = true }: { claim: Claim; className?: string; xp?: boolean }) {
  const tier = claim.locked.tier as Tier
  const t = TIER[tier] ?? TIER.EASY
  return (
    <span className={cx('inline-flex h-7 items-stretch overflow-hidden rounded-lg border border-line text-xs font-semibold', className)}>
      <span className="flex items-center gap-1.5 bg-level-soft pr-2 pl-1 text-level">
        <LevelBadge level={claim.locked.level} size="sm" solid />
        <span className="font-mono text-[11px]">LVL</span>
        <span className="sr-only">Level {claim.locked.level}</span>
      </span>
      <span className={cx('flex items-center gap-1.5 border-l border-line px-2', t.cls)}>
        <svg viewBox="0 0 12 10" aria-hidden className="h-2.5 w-3">
          {[0, 1, 2].map((i) => (
            <rect key={i} x={i * 4.5} y={6 - i * 3} width="3" height={4 + i * 3} rx="0.8" fill="currentColor" opacity={i < t.bars ? 1 : 0.25} />
          ))}
        </svg>
        {TIER_LABEL[tier]}
      </span>
      {xp && (
        <span className="flex items-center gap-1 border-l border-line bg-xp-soft px-2 font-mono text-xp">
          <Zap aria-hidden className="h-3 w-3 fill-current" />
          {claim.expectedPoints} XP
        </span>
      )}
    </span>
  )
}

// ---- Step status words (shared with the lane) ---------------------------------------------------------

const STATUS = {
  proved: 'Proved on GitHub',
  marked: 'Marked by you',
  skipped: 'Not needed',
  here: 'Up next',
  todo: 'Not yet',
}
export const statusOf = (d: StepDone, here: boolean): keyof typeof STATUS => (d ? d.how : here ? 'here' : 'todo')
export const STATUS_TEXT = (k: keyof typeof STATUS) => STATUS[k]

// ---- The modal ----------------------------------------------------------------------------------------

/** "Mark it yourself": asks first, and says what that means. */
function MarkYourself({ label, onConfirm, busy }: { label: string; onConfirm: () => void; busy: boolean }) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button type="button" onClick={() => setAsking(true)} className={buttonClass('secondary', 'sm')}>
        Mark it yourself
      </button>
    )
  return (
    <div role="group" aria-label="Confirm" className="w-full animate-fade-in rounded-lg border border-warn/40 bg-warn-soft/50 p-3 text-xs">
      <p className="font-semibold text-warn">Mark "{label}" as done without proof?</p>
      <p className="mt-0.5 text-muted">It shows as "Marked by you". Only do this if it really happened.</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => {
            onConfirm()
            setAsking(false)
          }}
          disabled={busy}
          className={buttonClass('primary', 'sm')}
        >
          Yes, mark it done
        </button>
        <button type="button" onClick={() => setAsking(false)} className={buttonClass('ghost', 'sm')}>
          Cancel
        </button>
      </div>
    </div>
  )
}

const LOG_ICON: Record<LogKind, LucideIcon> = {
  claimed: Flag,
  saved: Bookmark,
  asked: MessageSquare,
  goAhead: Hand,
  pr: GitPullRequest,
  changes: PenLine,
  merged: GitMerge,
  closed: CircleX,
}
const LOG_SOURCE: Record<LogEntry['source'], { text: string; dot: string; label: string }> = {
  github: { text: 'Proved on GitHub', dot: 'bg-accent text-accent-fg shadow-[0_0_10px_-2px_var(--accent)]', label: 'text-accent' },
  you: { text: 'Marked by you', dot: 'border-2 border-dashed border-line-strong bg-surface text-muted', label: 'text-muted' },
  sync: { text: 'From PR sync', dot: 'bg-level-soft text-level', label: 'text-level' },
  claim: { text: 'On OpenXP', dot: 'bg-surface-2 text-muted', label: 'text-muted' },
}
const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** The history as a timeline: an icon per event on a rail, the event, then where it came from and when. */
function Timeline({ log }: { log: LogEntry[] }) {
  if (log.length === 0) return <p className="py-6 text-center text-sm text-muted">Nothing has happened yet.</p>
  return (
    <ol className="relative">
      <span aria-hidden className="absolute top-4 bottom-4 left-[15px] w-0.5 rounded-full bg-line" />
      {log.map((e, i) => {
        const Icon = LOG_ICON[e.kind]
        const src = LOG_SOURCE[e.source]
        return (
          <li key={`${e.at}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
            <span className={cx('relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full ring-4 ring-surface', src.dot)}>
              <Icon aria-hidden className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              {e.url ? (
                <a href={e.url} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-1 text-sm font-semibold hover:text-accent">
                  {e.text}
                  <ArrowUpRight aria-hidden className="h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              ) : (
                <p className="text-sm font-semibold">{e.text}</p>
              )}
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                <span className={src.label}>{src.text}</span>
                <span aria-hidden className="text-line-strong">|</span>
                <span className="text-muted">{when(e.at)}</span>
                <span className="font-mono text-[10px] text-muted">({ago(e.at)})</span>
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

type Tab = 'next' | 'stats' | 'history'
const TABS: { id: Tab; label: string; icon: typeof ListChecks }[] = [
  { id: 'next', label: 'Next steps', icon: ListChecks },
  { id: 'stats', label: 'Stats', icon: ChartNoAxesColumn },
  { id: 'history', label: 'History', icon: History },
]

/** One row in Stats: a label on the left, the value on the right. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right text-sm font-semibold">{children}</dd>
    </div>
  )
}

/**
 * A lane's Details, in three plain tabs:
 * Next steps (what to do now, as a checklist, plus marking a step GitHub can't see), Stats (the numbers), History.
 * The steps themselves stay on the lane.
 */
export default function RaceDetails({ claim, onClose }: { claim: Claim; onClose: () => void }) {
  const queryClient = useQueryClient()
  const move = useMutation({
    mutationFn: (to: ClaimState) => moveClaim(claim.id, to),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['claims'] })
      queryClient.invalidateQueries({ queryKey: ['suggestions'] })
    },
  })
  const [tab, setTab] = useState<Tab>('next')
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  const done = steps(claim)
  const at = current(done)
  const manual = MANUAL_STATES.includes(claim.state)
  const now = headline(claim, done, at)
  const step = STEPS[Math.min(at, STEPS.length - 1)]
  // Steps GitHub hasn't proved that you may mark by hand: the one you're on, or the next (before a PR exists)
  const markable = STEPS.map((s, i) => ({ s, info: STEP_INFO[s.id], i })).filter(({ info, i }) => info.markable && !done[i] && manual && i <= at + 1)
  const log = raceLog(claim)
  const live = claim.live
  const pr = claim.evidence?.pr
  const others = Math.max(0, (live?.claimComments ?? 0) - (claim.evidence?.asked ? 1 : 0))
  const rivals = Math.max(0, (live?.linkedPrAttempts ?? 0) - (pr?.state === 'OPEN' ? 1 : 0))
  const below = (claim.locked.level ?? 0) < (claim.locked.userLevel ?? 0)

  // Focus in, Escape to close, lock the page behind
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKey)
      before?.focus?.()
    }
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-50 grid animate-fade-in place-items-center bg-black/55 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="race-title"
        tabIndex={-1}
        className="flex h-[min(32rem,85vh)] w-[min(34rem,100%)] animate-modal-in flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl outline-none"
      >
        <header className="flex items-start justify-between gap-4 px-5 pt-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] text-muted">
              {claim.issue.repoFullName} <span className="text-line-strong">|</span> #{claim.issue.number}
            </p>
            <h2 id="race-title" className="mt-0.5 font-semibold leading-snug">
              {claim.issue.title}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
            <X aria-hidden className="h-4 w-4" />
          </button>
        </header>

        <div role="tablist" aria-label="Details" className="mt-3 flex gap-1 border-b border-line px-5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cx(
                '-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-semibold transition-colors',
                tab === t.id ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-fg',
              )}
            >
              <t.icon aria-hidden className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="flex-1 overflow-y-auto px-5 py-4">
          {tab === 'next' && (
            <div className="space-y-5">
              <div>
                <p className="text-xs text-muted">Now</p>
                <p className={cx('font-semibold', now.tone === 'warn' ? 'text-warn' : now.tone === 'success' ? 'text-success' : 'text-fg')}>{now.text}</p>
              </div>
              {at < STEPS.length && (
                <div>
                  <p className="text-xs text-muted">Tips for {step.label}</p>
                  <ul className="mt-1.5 space-y-1.5 text-sm">
                    {STEP_INFO[step.id].tips.map((t) => (
                      <li key={t} className="flex gap-2">
                        <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {markable.length > 0 && (
                <div className="rounded-xl bg-surface-2/60 p-3">
                  <p className="text-sm font-semibold">GitHub can't see it?</p>
                  <p className="text-xs text-muted">If it happened somewhere else, like a yes on Discord, mark it yourself.</p>
                  <ul className="mt-2.5 space-y-2.5">
                    {markable.map(({ s, info }) => (
                      <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm">
                          <s.icon aria-hidden className="h-4 w-4 text-muted" /> {s.label}
                        </span>
                        <MarkYourself label={s.label} onConfirm={() => move.mutate(info.markable!)} busy={move.isPending} />
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 empty:hidden">
                    <UpgradePrompt error={move.error} />
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'stats' && (
            <dl className="divide-y divide-line">
              <Row label="Racing for">{daysSince(claim.createdAt) === 0 ? 'Today' : `${daysSince(claim.createdAt)} days`}</Row>
              <Row label="Competition">
                <span className={others + rivals > 0 ? 'text-warn' : 'text-success'}>
                  {others + rivals === 0 ? 'Nobody else on it' : [others > 0 && `${others} others asked`, rivals > 0 && `${rivals} rival PR${rivals === 1 ? '' : 's'}`].filter(Boolean).join(' | ')}
                </span>
              </Row>
              {live?.replyHours != null && <Row label="Maintainers reply in">{duration(live.replyHours)}</Row>}
              {live?.health != null && (
                <Row label="Repo health">
                  <span className={live.health < 50 ? 'text-warn' : ''}>{live.health}/100</span>
                </Row>
              )}
              {pr && (
                <Row label={`PR #${pr.number}`}>
                  {pr.checks && <span className={pr.checks === 'passing' ? 'text-success' : pr.checks === 'failing' ? 'text-danger' : 'text-warn'}>checks {pr.checks}</span>}
                  <span className="ml-2 font-mono text-xs">
                    <span className="text-success">+{pr.additions}</span> <span className="text-danger">−{pr.deletions}</span>
                  </span>
                </Row>
              )}
              <Row label="XP if merged">
                <span className="font-mono text-xs font-normal text-muted">
                  {claim.locked.basePoints} × {claim.multiplier}
                  {below ? ' × below level' : ''} ={' '}
                </span>
                <span className="font-mono text-xp">{claim.expectedPoints} XP</span>
              </Row>
              <Row label="Last checked on GitHub">{claim.evidence ? ago(claim.evidence.checkedAt) : 'Not yet'}</Row>
            </dl>
          )}

          {tab === 'history' && <Timeline log={log} />}
        </div>

        {manual && claim.state !== 'WATCHING' && (
          <footer className="border-t border-line px-5 py-3">
            <button type="button" onClick={() => move.mutate('WATCHING')} disabled={move.isPending} className={buttonClass('ghost', 'sm')}>
              <Undo2 aria-hidden className="h-3.5 w-3.5" /> Move back to Saved
            </button>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  )
}
