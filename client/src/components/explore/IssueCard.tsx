import { useCallback, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  ArrowUpRight,
  Bookmark,
  LifeBuoy,
  Bot,
  Check,
  ChevronDown,
  ExternalLink,
  GitMerge,
  Globe,
  Lock,
  MessageCircle,
  RefreshCw,
  Star,
  TriangleAlert,
  Undo2,
  Users,
  X,
  Zap,
  type LucideProps,
} from 'lucide-react'
import { ApiError } from '../../api/client'
import { createClaim, deleteClaim } from '../../api/claims'
import { recheckIssue } from '../../api/feed'
import type { ClaimState } from '../../types/claims'
import type { FeedIssue } from '../../types/feed'
import type { Tier } from '../../types/scoring'
import { cx } from '../../utils/cx'
import { ago, duration, plural } from '../../utils/format'
import { techName } from '../../utils/stack'
import DocsModal from './DocsModal'
import TechLogo from '../settings/TechLogo'
import TierBadge from '../scoring/TierBadge'
import UpgradePrompt from '../plans/UpgradePrompt'
import { buttonClass } from '../ui/buttonClass'
import GitHubMark from '../ui/GitHubMark'
import LevelBadge from '../ui/LevelBadge'
import { useNow } from '../../hooks/useNow'

const STALE_AFTER_HOURS = 24
type Tone = 'success' | 'warn' | 'danger' | 'muted'
// The card's cut corner and glow take the difficulty colour
const TIER_STROKE: Record<Tier, string> = { EASY: 'stroke-success', MEDIUM: 'stroke-warn', HARD: 'stroke-danger' }
const TIER_GLOW: Record<Tier, string> = { EASY: 'var(--success-soft)', MEDIUM: 'var(--warn-soft)', HARD: 'var(--danger-soft)' }
const CUT = 16
const SHAPE = `polygon(${CUT}px 0, 100% 0, 100% 100%, 0 100%, 0 ${CUT}px)`
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n))

/** A repo file: present (tick) or missing (cross). */
function Has({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className={cx('inline-flex items-center gap-1', ok ? 'text-success' : 'text-muted')}>
      {ok ? <Check aria-hidden className="h-3 w-3" /> : <X aria-hidden className="h-3 w-3" />}
      {children}
      <span className="sr-only">{ok ? '(yes)' : '(no)'}</span>
    </span>
  )
}

const TONE_TEXT: Record<Tone, string> = { success: 'text-success', warn: 'text-warn', danger: 'text-danger', muted: 'text-muted' }

/** One signal: an icon in its status colour, a bold value and a short label (e.g. "65% PRs merged"). */
const Signal = ({ icon: Icon, tone, value, label }: { icon: ComponentType<LucideProps>; tone: Tone; value?: ReactNode; label: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5">
    <Icon aria-hidden className={cx('h-3 w-3', TONE_TEXT[tone])} strokeWidth={2.25} />
    {value !== undefined && <strong className="font-semibold text-fg">{value}</strong>}
    {value !== undefined && ' '}
    <span>{label}</span>
  </span>
)

/** One repo fact in Details: a small label over its value. */
const Fact = ({ label, testId, children }: { label: string; testId?: string; children: ReactNode }) => (
  <div data-testid={testId}>
    <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{label}</dt>
    <dd className="mt-0.5 text-sm font-semibold">{children}</dd>
  </div>
)

const rateTone = (r: number): Tone => (r >= 0.5 ? 'success' : r >= 0.25 ? 'warn' : 'danger')
const replyTone = (h: number): Tone => (h <= 48 ? 'success' : h <= 168 ? 'warn' : 'danger')
const healthTone = (h: number | null) => (h == null ? 'text-muted' : h >= 70 ? 'text-success' : h >= 40 ? 'text-warn' : 'text-danger')

/**
 * One issue in the feed, kept short like a search result: repo, title, level and XP, difficulty, language
 * and tech, why it fits, and one plain line of signals. A few clear facts more are behind "Details".
 * Opening it re-checks the issue live on GitHub. `claimsFull` disables Claim when every claim slot is in use.
 */
export default function IssueCard({ issue, index = 0, claimsFull = null }: { issue: FeedIssue; index?: number; claimsFull?: number | null }) {
  const queryClient = useQueryClient()
  const recheck = useMutation({ mutationFn: () => recheckIssue(issue.id) })
  const [claimState, setClaimState] = useState<ClaimState | null>(issue.claimState ?? null)
  const [justClaimed, setJustClaimed] = useState(false)
  const [open, setOpen] = useState(false)
  const [docsOpen, setDocsOpen] = useState(false)
  const now = useNow()
  const closeDocs = useCallback(() => setDocsOpen(false), [])
  const [claimId, setClaimId] = useState<string | null>(issue.claimId ?? null)
  const track = useMutation({
    mutationFn: (state: 'COMMENTED' | 'WATCHING') => createClaim(issue.id, state),
    onSuccess: (c) => {
      setClaimState(c.state)
      setClaimId(c.id)
      setJustClaimed(true)
      queryClient.invalidateQueries({ queryKey: ['claims'] })
      queryClient.invalidateQueries({ queryKey: ['suggestions'] })
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'ALREADY_CLAIMED') setClaimState(err.body.state as ClaimState)
    },
  })
  // Changed your mind: stop tracking it right here, no trip to the Tracker
  const undo = useMutation({
    mutationFn: () => deleteClaim(claimId!),
    onSuccess: () => {
      setClaimState(null)
      setClaimId(null)
      setJustClaimed(false)
      track.reset()
      queryClient.invalidateQueries({ queryKey: ['claims'] })
      queryClient.invalidateQueries({ queryKey: ['suggestions'] })
    },
  })
  const live = recheck.data
  const isAssigned = live?.isAssigned ?? issue.isAssigned
  const openPrs = live?.linkedPrAttempts ?? issue.linkedPrAttempts
  const claims = live?.claimComments ?? issue.claimComments
  const closed = live?.state === 'closed'
  const taken = closed || isAssigned || openPrs > 0
  const checkedAt = live?.lastCheckedAt ?? issue.lastCheckedAt
  const stale = !checkedAt || now - new Date(checkedAt).getTime() > STALE_AFTER_HOURS * 3_600_000
  const r = issue.repo
  const about = r.about ?? null
  const recheckNow = () => recheck.mutate()
  const detailsId = `issue-${issue.id}-details`
  const disabled = issue.locked || taken || track.isPending
  // Real frameworks and tools only: github-actions (on nearly every repo) is already "Tests run on PRs", and Node.js says
  // nothing new on a JavaScript or TypeScript repo
  const jsRepo = r.primaryLanguage === 'JavaScript' || r.primaryLanguage === 'TypeScript'
  const tech = r.detectedTech
    .map(techName)
    .filter((t): t is string => t !== null && !(t === 'Node.js' && jsRepo))
    .slice(0, 3)

  const competition: { tone: Tone; label: string } = taken
    ? { tone: 'danger', label: closed ? 'Closed' : 'Taken' }
    : claims > 0
      ? { tone: 'warn', label: `${plural(claims, 'person')} asked`.replace('persons', 'people') }
      : { tone: 'success', label: 'Nobody on it yet' }
  const xpWhy = issue.belowLevel ? 'half, as it’s below your level' : issue.multiplier > 1 ? 'bigger repo bonus' : issue.multiplier < 1 ? 'smaller repo' : null
  const formula = issue.belowLevel
    ? `${issue.basePoints} × ${issue.multiplier} × ½ = ${issue.effectivePoints} XP`
    : issue.multiplier === 1
      ? `${issue.effectivePoints} XP`
      : `${issue.basePoints} × ${issue.multiplier} = ${issue.effectivePoints} XP`

  return (
    <li
      className={cx('group/card relative p-px transition-colors duration-200', issue.locked ? 'bg-line' : 'bg-line hover:bg-line-strong')}
      style={{ clipPath: SHAPE, '--i': index } as CSSProperties}
      data-testid="issue-card"
      data-locked={issue.locked || undefined}
    >
      <div className="relative bg-surface px-5 py-4" style={{ clipPath: SHAPE }}>
        {/* Difficulty: a mark along the cut corner and a faint glow from it */}
        <span aria-hidden className="pointer-events-none absolute inset-0 opacity-70" style={{ backgroundImage: `radial-gradient(circle at 0 0, ${TIER_GLOW[issue.tier]}, transparent 220px)` }} />
        <svg aria-hidden className="pointer-events-none absolute top-0 left-0" width={CUT} height={CUT} viewBox={`0 0 ${CUT} ${CUT}`}>
          <line x1="0" y1={CUT} x2={CUT} y2="0" className={TIER_STROKE[issue.tier]} strokeWidth="4" />
        </svg>

        {/* Two columns: what it is (left), what it pays and how it looks (right) */}
        <div className={cx('relative flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6', issue.locked && 'opacity-60')}>
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 items-center gap-2 font-mono text-xs text-muted">
              <GitHubMark className="h-3.5 w-3.5 shrink-0" />
              {r.url ? (
                <a href={r.url} target="_blank" rel="noreferrer" className="truncate hover:text-fg hover:underline">
                  {r.fullName}
                </a>
              ) : (
                <span className="truncate">{r.fullName}</span>
              )}
              <span className="inline-flex shrink-0 items-center gap-0.5">
                <Star aria-hidden className="h-3 w-3" />
                {compact(r.stars)}
                <span className="sr-only">stars</span>
              </span>
              {r.isPractice && <span className="shrink-0 rounded bg-level-soft px-1.5 font-sans text-[10px] font-semibold text-level">practice</span>}
            </p>

            {/* Title */}
            <a href={issue.url} target="_blank" rel="noreferrer" onClick={recheckNow} className="mt-2 flex items-start gap-1 text-base leading-snug font-semibold transition-colors hover:text-accent">
              <span>
                #{issue.number} {issue.title}
              </span>
              <ArrowUpRight aria-hidden className="mt-0.5 h-4 w-4 shrink-0 opacity-0 transition-opacity group-hover/card:opacity-100" />
            </a>

            {/* Difficulty (pill), language (logo), tools (plain text): three different looks for three different things */}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
              <TierBadge tier={issue.tier} />
              {r.primaryLanguage && (
                <span className="inline-flex items-center gap-1.5 font-medium" data-testid="language">
                  <TechLogo name={r.primaryLanguage} className="h-3.5 w-3.5" />
                  {r.primaryLanguage}
                </span>
              )}
              {tech.length > 0 && <span className="text-muted">with {tech.join(', ')}</span>}
            </div>

            {issue.whyChips.length > 0 && (
              <ul aria-label="Why this fits you" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {issue.whyChips.slice(0, 3).map((w) => (
                  <li key={w} className="inline-flex items-center gap-1">
                    <Check aria-hidden className="h-3.5 w-3.5 text-accent" strokeWidth={3} />
                    {w}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:items-end">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-lg border border-level/40 bg-level-soft py-0.5 pr-2 pl-1 font-mono text-xs font-bold text-level">
                <LevelBadge level={issue.level} size="sm" />
                <span>L{issue.level}</span>
              </span>
              <span className={cx('inline-flex items-center gap-1 rounded-lg border border-xp/40 bg-xp-soft px-2 py-0.5 font-mono text-sm font-bold text-xp', justClaimed && 'animate-pop')}>
                <Zap aria-hidden className="h-3.5 w-3.5 fill-current" />
                {issue.effectivePoints}
                <span className="text-[10px]">XP</span>
              </span>
            </div>

            {issue.effectivePoints !== issue.basePoints && (
              <p className="-mt-1 font-mono text-[10px] text-muted" data-testid="points">
                {formula}
                {xpWhy && <span className="font-sans"> ({xpWhy})</span>}
              </p>
            )}

            {/* Will it get merged, and who else wants it */}
            <p className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-muted sm:flex-col sm:items-end" data-testid="signals">
              {r.mergeRate != null && <Signal icon={GitMerge} tone={rateTone(r.mergeRate)} value={`${Math.round(r.mergeRate * 100)}%`} label="PRs merged" />}
              {r.medianReplyHours != null && <Signal icon={MessageCircle} tone={replyTone(r.medianReplyHours)} value={duration(r.medianReplyHours)} label="to first reply" />}
              <Signal icon={Users} tone={competition.tone} label={<span className="font-semibold text-fg">{competition.label}</span>} />
            </p>
          </div>
        </div>

        {issue.locked && (
          <p className="relative mt-3 inline-flex items-center gap-1.5 rounded-lg border border-level/40 bg-level-soft px-2.5 py-1 text-xs font-semibold text-level">
            <Lock aria-hidden className="h-3.5 w-3.5" />
            <span>Unlocks at {issue.unlocksAt?.toLocaleString()} XP</span>
          </p>
        )}
        {taken && (
          <p role="alert" className="relative mt-3 flex items-center gap-2 rounded-xl border border-danger/40 bg-danger-soft p-2.5 text-xs text-danger">
            <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
            {closed ? 'This issue was closed.' : isAssigned ? 'Someone was just assigned to this issue.' : 'Someone opened a PR for this issue.'} Pick another one.
          </p>
        )}
        {undo.error && (
          <p role="alert" className="relative mt-3 text-xs text-danger">
            Couldn't undo: {(undo.error as Error).message}
          </p>
        )}
        {track.error && !(track.error instanceof ApiError && ['PLAN_LIMIT', 'ALREADY_CLAIMED'].includes(track.error.code)) && (
          <p role="alert" className="relative mt-3 text-xs text-danger">
            {(track.error as Error).message}
          </p>
        )}
        <div className="relative mt-3 empty:hidden">
          <UpgradePrompt error={track.error} />
        </div>

        {/* Actions */}
        <div className="relative mt-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {claimState ? (
              <>
                <Link
                  to={claimState === 'WATCHING' ? '/tracker?tab=watchlist' : '/tracker'}
                  className={buttonClass('secondary', 'sm', cx('border-success/50 bg-success-soft text-success hover:border-success hover:text-success', justClaimed && 'animate-pop'))}
                >
                  <Check aria-hidden className="h-3.5 w-3.5" />
                  {claimState === 'WATCHING' ? 'Saved | view in Watchlist' : 'Claimed | view in Tracker'}
                </Link>
                {claimId && (
                  <button
                    type="button"
                    onClick={() => undo.mutate()}
                    disabled={undo.isPending}
                    aria-label={claimState === 'WATCHING' ? 'Undo save' : 'Undo claim'}
                    className={buttonClass('ghost', 'sm')}
                  >
                    <Undo2 aria-hidden className="h-3.5 w-3.5" />
                    {undo.isPending ? 'Undoing…' : 'Undo'}
                  </button>
                )}
              </>
            ) : (
              <>
                <button type="button" onClick={() => track.mutate('COMMENTED')} disabled={disabled || claimsFull !== null} className={buttonClass('primary', 'sm')}>
                  <Zap aria-hidden className="h-3.5 w-3.5" />
                  Claim
                </button>
                <button type="button" onClick={() => track.mutate('WATCHING')} disabled={disabled} className={buttonClass('ghost', 'sm')}>
                  <Bookmark aria-hidden className="h-3.5 w-3.5" />
                  Save
                </button>
              </>
            )}
            <a href={issue.url} target="_blank" rel="noreferrer" onClick={recheckNow} className={buttonClass('ghost', 'sm')}>
              <ExternalLink aria-hidden className="h-3.5 w-3.5" />
              Open issue
            </a>
            <button type="button" onClick={() => setDocsOpen(true)} className={buttonClass('ghost', 'sm')}>
              <LifeBuoy aria-hidden className="h-3.5 w-3.5" />
              Help
            </button>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted">
            {r.pushedAt && <span className="hidden sm:inline">last committed {ago(r.pushedAt)}</span>}
            <button
              type="button"
              aria-expanded={open}
              aria-controls={detailsId}
              onClick={() => setOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold hover:bg-surface-2 hover:text-fg"
            >
              Details
              <ChevronDown aria-hidden className={cx('h-3.5 w-3.5 transition-transform duration-200', open && 'rotate-180')} />
            </button>
          </div>
        </div>

        {claimsFull !== null && !claimState && !disabled && (
          <p className="relative mt-2 text-xs text-muted">
            All {claimsFull} of your claim slots are in use.{' '}
            <Link to="/tracker" className="font-semibold text-accent hover:underline">
              Finish or drop one
            </Link>{' '}
            or{' '}
            <Link to="/plans" className="font-semibold text-xp hover:underline">
              go Pro
            </Link>{' '}
            for unlimited claims.
          </p>
        )}

        {/* Details: about the repo, in plain facts */}
        {open && (
          <div id={detailsId} className="relative mt-4 animate-fade-up border-t border-dashed border-line pt-4">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">About {r.fullName}</p>
                {about?.description && <p className="mt-1 line-clamp-2 max-w-2xl text-sm text-muted">{about.description}</p>}
              </div>
              <p className="flex shrink-0 items-center gap-3 text-xs">
                {r.url && (
                  <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                    <GitHubMark className="h-3.5 w-3.5" /> Repo on GitHub
                  </a>
                )}
                {about?.homepage && (
                  <a href={about.homepage} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                    <Globe aria-hidden className="h-3.5 w-3.5" /> Website
                  </a>
                )}
              </p>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
              <Fact label="Stars">{r.stars.toLocaleString()}</Fact>
              {about?.contributorsCount != null && <Fact label="Contributors">{about.contributorsCount.toLocaleString()}</Fact>}
              {about?.openIssuesCount != null && <Fact label="Open issues">{about.openIssuesCount.toLocaleString()}</Fact>}
              <Fact label="Last commit">{r.pushedAt ? ago(r.pushedAt) : 'unknown'}</Fact>
              <Fact label="Health" testId="health">
                <span className={healthTone(r.health)}>{r.health == null ? 'checking…' : `${r.health}/100`}</span>
              </Fact>
              <Fact label="PRs merged">{r.mergeRate != null ? `${Math.round(r.mergeRate * 100)}%` : 'unknown'}</Fact>
              <Fact label="First reply">{r.medianReplyHours != null ? duration(r.medianReplyHours) : 'unknown'}</Fact>
              <Fact label="License">{r.license ?? 'none'}</Fact>
              {about?.createdAtGh && <Fact label="Started">{new Date(about.createdAtGh).getFullYear()}</Fact>}
              <Fact label="Forks">{r.forks.toLocaleString()}</Fact>
            </dl>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <Has ok={r.hasContributing}>Contributing guide</Has>
              <Has ok={r.hasCoc}>Code of conduct</Has>
              <Has ok={r.hasCi}>Tests run on PRs</Has>
              {r.aiPolicy === 'MENTIONED' && (
                <span className="inline-flex items-center gap-1 font-semibold text-warn">
                  <Bot aria-hidden className="h-3 w-3" /> AI policy: read it first
                </span>
              )}
            </div>

            {(r.topLanguages.length > 0 || tech.length > 0 || (about?.topics.length ?? 0) > 0) && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
                {r.topLanguages.slice(0, 4).map((l) => (
                  <span key={l} className="inline-flex items-center gap-1.5 text-fg">
                    <TechLogo name={l} className="h-3.5 w-3.5" />
                    {l}
                  </span>
                ))}
                {tech.map((t) => (
                  <span key={t}>{t}</span>
                ))}
                {about?.topics.slice(0, 6).map((t) => (
                  <span key={t} className="font-mono">
                    #{t}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-3 flex justify-end">
              <div className="flex items-center gap-2 text-xs text-muted">
                <button
                  type="button"
                  onClick={recheckNow}
                  disabled={recheck.isPending}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold hover:bg-surface-2 hover:text-fg disabled:opacity-50"
                >
                  <RefreshCw aria-hidden className={cx('h-3 w-3', recheck.isPending && 'animate-spin')} />
                  {recheck.isPending ? 'Checking…' : 'Check now'}
                </button>
                <span className={cx(stale && 'text-warn')}>
                  {stale ? 'may be outdated | ' : ''}checked {ago(checkedAt)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
      {docsOpen && <DocsModal issue={issue} onClose={closeDocs} />}
    </li>
  )
}
