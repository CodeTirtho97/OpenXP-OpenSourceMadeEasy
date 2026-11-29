import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, ChevronRight, CircleAlert, GitMerge, Loader2, PanelRightOpen, ScanSearch, Trash2, TriangleAlert, Zap } from 'lucide-react'
import { deleteClaim } from '../../api/claims'
import type { Claim } from '../../types/claims'
import { cx } from '../../utils/cx'
import { ago } from '../../utils/format'
import Tooltip from '../ui/Tooltip'
import RaceDetails, { StatPlate } from './RaceDetails'
import { FINISH, STEPS, STEP_INFO, changesAsked, current, hazards, headline, mergedNotSynced, statusOf, steps, STATUS_TEXT, type StepDone } from './stages'

/** Centre of node i on the branch (nodes are 36px; the five gaps share the rest), as a CSS length. */
const nodeX = (i: number) => `calc(18px + ${i} * (100% - 36px) / ${FINISH})`
const BUBBLE = '18rem'

/** A bin icon that asks "Remove?" in place before it stops tracking the issue. */
export function RemoveButton({ claim }: { claim: Claim }) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => deleteClaim(claim.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['claims'] })
      queryClient.invalidateQueries({ queryKey: ['suggestions'] })
    },
  })
  const [asking, setAsking] = useState(false)
  if (asking)
    return (
      <span className="inline-flex animate-fade-in items-center gap-1.5 text-xs">
        <span className="text-muted">Stop tracking?</span>
        <button type="button" onClick={() => remove.mutate()} disabled={remove.isPending} className="rounded-md bg-danger-soft px-2 py-0.5 font-semibold text-danger hover:bg-danger hover:text-white">
          Remove
        </button>
        <button type="button" onClick={() => setAsking(false)} className="rounded-md px-2 py-0.5 font-semibold text-muted hover:bg-surface-2 hover:text-fg">
          Keep
        </button>
      </span>
    )
  return (
    <button type="button" onClick={() => setAsking(true)} aria-label={`Remove ${claim.issue.title}`} className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger">
      <Trash2 aria-hidden className="h-3.5 w-3.5" />
    </button>
  )
}

/** The issue line shared by lanes and retired rows: repo and number, then the title linking to GitHub. */
export function IssueTitle({ claim }: { claim: Claim }) {
  return (
    // Takes the room its row has left and wraps inside it (two lines at most), so buttons beside it never get pushed down
    <div className="min-w-0 flex-1">
      <p className="truncate font-mono text-[11px] text-muted">
        {claim.issue.repoFullName} <span className="text-line-strong">|</span> #{claim.issue.number}
      </p>
      <a href={claim.issue.url} target="_blank" rel="noreferrer" className="group/t mt-0.5 inline-flex max-w-full items-start gap-1 font-semibold leading-snug hover:text-accent">
        <span className="line-clamp-2 wrap-anywhere">{claim.issue.title}</span>
        <ArrowUpRight aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted opacity-0 transition-all group-hover/t:translate-x-0.5 group-hover/t:-translate-y-0.5 group-hover/t:opacity-100" />
      </a>
    </div>
  )
}


/** A stretch of the line between two nodes: a glowing bar that fills in once both ends are done, a dashed track before that. */
function Segment({ filled, tone = 'accent', delay }: { filled: boolean; tone?: 'accent' | 'success'; delay: number }) {
  return (
    <span aria-hidden className="relative mx-1 h-1 flex-1 rounded-full">
      <span className="absolute inset-0 border-t-2 border-dashed border-line-strong" style={{ top: '1px' }} />
      {filled && (
        <span
          className={cx(
            'absolute inset-0 origin-left animate-bar-fill rounded-full',
            tone === 'success' ? 'bg-success shadow-[0_0_10px_-1px_var(--success)]' : 'bg-accent shadow-[0_0_10px_-1px_var(--accent)]',
          )}
          style={{ animationDelay: `${delay}ms` }}
        />
      )}
    </span>
  )
}

/**
 * The branch: a node per step, then the merge. A step fills in and glows only once it's done (proved, or marked by you);
 * the line between two done steps fills up. Your avatar sits on the last done step, so it never claims a step you
 * haven't reached; the next step waits as a quiet dashed outline.
 */
function Branch({ claim, done, at, picked, onPick, avatarUrl }: { claim: Claim; done: StepDone[]; at: number; picked: number; onPick: (i: number) => void; avatarUrl?: string }) {
  const warn = changesAsked(claim)
  const you = Math.min(at, FINISH) - 1 // the last done step
  return (
    <ol className="flex items-center">
      {STEPS.map((s, i) => {
        const d = done[i]
        const next = i === at
        const isYou = i === you
        return (
          <li key={s.id} className={cx('flex items-center', i > 0 && 'flex-1')}>
            {i > 0 && <Segment filled={Boolean(done[i - 1] && d)} delay={i * 120} />}
            <button
              type="button"
              onClick={() => onPick(i)}
              aria-pressed={i === picked}
              aria-label={`${s.label}: ${STATUS_TEXT(statusOf(d, next))}`}
              className={cx(
                'relative grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 transition-all duration-200 hover:scale-110 focus-visible:scale-110',
                i === picked && 'ring-2 ring-fg/20 ring-offset-2 ring-offset-bg',
                d?.how === 'proved'
                  ? 'border-accent bg-accent text-accent-fg shadow-[0_0_14px_-3px_var(--accent)]'
                  : d?.how === 'marked'
                    ? 'border-dashed border-accent bg-accent-soft text-accent'
                    : d?.how === 'skipped'
                      ? 'border-line bg-surface-2 text-muted opacity-60'
                      : next
                        ? warn && s.id === 'review'
                          ? 'border-warn bg-warn-soft text-warn shadow-[0_0_0_4px_color-mix(in_oklab,var(--warn)_18%,transparent),0_0_16px_-2px_var(--warn)]'
                          : 'border-accent bg-accent-soft text-accent shadow-[0_0_0_4px_color-mix(in_oklab,var(--accent)_18%,transparent),0_0_16px_-2px_var(--accent)]'
                        : 'border-line bg-surface text-muted/60 hover:border-accent hover:text-accent',
              )}
            >
              {/* The step you're on next: a slow ring pulsing out of it */}
              {next && !d && <span aria-hidden className={cx('pointer-events-none absolute -inset-1 animate-ping rounded-full border-2 opacity-30 [animation-duration:2.4s]', warn && s.id === 'review' ? 'border-warn' : 'border-accent')} />}
              {isYou && avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full rounded-full object-cover" /> : <s.icon aria-hidden className="h-4 w-4" />}
              <span
                className={cx(
                  'absolute top-full mt-1.5 font-mono text-[10px] whitespace-nowrap max-sm:hidden',
                  d && d.how !== 'skipped' ? 'text-accent' : next ? (warn && s.id === 'review' ? 'font-bold text-warn' : 'rounded bg-accent-soft px-1 font-bold text-accent') : 'text-muted',
                )}
              >
                {s.label}
              </span>
            </button>
          </li>
        )
      })}
      <li className="flex flex-1 items-center">
        <Segment filled={at >= FINISH && claim.state === 'MERGED'} tone="success" delay={FINISH * 120} />
        <Tooltip align="end" content={<MergeTip claim={claim} />}>
        <button
          type="button"
          onClick={() => onPick(FINISH)}
          aria-pressed={picked === FINISH}
          aria-label="Merge"
          className={cx(
            'relative grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 transition-all hover:scale-110',
            picked === FINISH && 'ring-2 ring-fg/20 ring-offset-2 ring-offset-bg',
            claim.state === 'MERGED' ? 'border-success bg-success text-bg shadow-[0_0_14px_-3px_var(--success)]' : 'border-dashed border-success/50 text-success/70',
          )}
        >
          <GitMerge aria-hidden className="h-4 w-4" />
          {/* The prize */}
          <span className="absolute top-full right-0 mt-1.5 inline-flex items-center gap-1 rounded-md bg-xp-soft px-1.5 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap text-xp shadow-[0_0_14px_-4px_var(--xp)] ring-1 ring-xp/40">
            <Zap aria-hidden className="h-2.5 w-2.5 fill-current" />
            {claim.expectedPoints} XP
          </span>
        </button>
        </Tooltip>
      </li>
    </ol>
  )
}


/** When the XP at the end of the lane is actually earned. */
function MergeTip({ claim }: { claim: Claim }) {
  return (
    <>
      <span className="flex items-center gap-1 font-semibold text-xp">
        <Zap aria-hidden className="h-3 w-3 fill-current" /> {claim.expectedPoints} XP on merge
      </span>
      <span className="mt-0.5 block text-muted">
        Earned only once every step is done and your PR is merged. Sync then verifies the merge on GitHub and adds the XP.
      </span>
      {mergedNotSynced(claim) && <span className="mt-1 block font-semibold text-success">Merged! Press Sync now to collect it.</span>}
    </>
  )
}

/** What "Check now" does, and how it differs from Sync. */
function CheckTip() {
  return (
    <>
      <span className="block font-semibold">Check this step</span>
      <span className="block text-muted">Looks on GitHub for proof of this step, right now. Free: it doesn't use a sync and doesn't add XP.</span>
    </>
  )
}

/**
 * The bubble under the picked step, always open: the step and its status, one line on what's happening
 * (or the proof, or what the step means), then one action that fits and a way into Details.
 */
function StepBubble({ claim, done, at, picked, onCheck, checking, onMore }: { claim: Claim; done: StepDone[]; at: number; picked: number; onCheck: () => void; checking: boolean; onMore: () => void }) {
  const finish = picked >= FINISH
  const s = finish ? null : STEPS[picked]
  const d = finish ? null : done[picked]
  const here = picked === at
  const h = here || finish ? headline(claim, done, at) : null
  const statusKey = finish ? null : statusOf(d, here)
  const status = finish ? (at >= FINISH ? 'Done' : `${claim.expectedPoints} XP waiting`) : STATUS_TEXT(statusKey!)
  // The step you're on stands out: accent (or amber when changes were asked) edge, tint and chip
  const focus = here && !d ? (h?.tone === 'warn' ? 'warn' : 'accent') : null
  const chip = finish ? 'bg-xp-soft text-xp' : d?.how === 'proved' ? 'bg-accent-soft text-accent' : focus === 'warn' ? 'bg-warn text-bg' : focus ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted'
  const prUrl = claim.evidence?.pr?.url ?? claim.pr?.url
  const tone = h?.tone === 'warn' ? 'text-warn' : h?.tone === 'success' ? 'text-success' : 'text-fg'
  const link = 'inline-flex items-center gap-1 font-semibold transition-colors'

  // One action that fits: the PR once there is one; else look again for a step not done yet; else the proof or the issue
  const action =
    !d && !finish && picked > 0 && !(picked >= 3 && prUrl) ? (
      <Tooltip content={<CheckTip />} align="center">
        <button type="button" onClick={onCheck} disabled={checking} className={cx(link, 'text-accent hover:underline')}>
          {checking ? <Loader2 aria-hidden className="h-3 w-3 animate-spin" /> : <ScanSearch aria-hidden className="h-3 w-3" />}
          {checking ? 'Checking…' : 'Check now'}
        </button>
      </Tooltip>
    ) : (
      <a href={d?.url ?? (picked >= 3 && prUrl ? prUrl : claim.issue.url)} target="_blank" rel="noreferrer" className={cx(link, 'text-accent hover:underline')}>
        {d?.url ? 'See proof' : picked >= 3 && prUrl ? 'Open PR' : 'Open issue'}
        <ArrowUpRight aria-hidden className="h-3 w-3" />
      </a>
    )

  return (
    <div className="relative mt-1" data-testid="step-bubble">
      {/* Arrow pointing up at the step */}
      <span
        aria-hidden
        className={cx(
          'absolute -top-1.5 z-10 h-3 w-3 -translate-x-1/2 rotate-45 border-t border-l transition-[left] duration-300',
          focus === 'warn' ? 'border-warn/60 bg-warn-soft' : focus ? 'border-accent/60 bg-accent-soft' : 'border-line bg-surface',
        )}
        style={{ left: nodeX(picked) }}
      />
      <div
        className={cx(
          'overflow-hidden rounded-xl border shadow-lg transition-[margin] duration-300',
          focus === 'warn' ? 'border-warn/60 bg-surface shadow-[0_8px_24px_-12px_var(--warn)]' : focus ? 'border-accent/60 bg-surface shadow-[0_8px_24px_-12px_var(--accent)]' : 'border-line bg-surface shadow-black/10',
        )}
        data-focus={focus ?? undefined}
        style={{ width: BUBBLE, maxWidth: '100%', marginLeft: `clamp(0px, calc(${nodeX(picked)} - ${BUBBLE} / 2), calc(100% - ${BUBBLE}))` }}
      >
        <div className={cx('px-3.5 pt-2.5 pb-2', focus === 'warn' ? 'bg-warn-soft/50' : focus && 'bg-accent-soft/50')}>
          <p className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold">
              {s ? <s.icon aria-hidden className={cx('h-3.5 w-3.5', focus === 'warn' ? 'text-warn' : focus ? 'text-accent' : 'text-muted')} /> : <GitMerge aria-hidden className="h-3.5 w-3.5 text-success" />}
              {focus && <span className="sr-only">Next step:</span>}
              {s ? s.label : 'Merge'}
            </span>
            <span className={cx('rounded px-1.5 py-px text-[10px] font-semibold', chip)}>{status}</span>
          </p>
          <p className={cx('mt-1 line-clamp-2 text-sm leading-snug', h ? cx('font-semibold', tone) : 'text-fg')}>
            {h ? h.text : d ? `${d.text}${d.at ? `, ${ago(d.at)}` : ''}` : STEP_INFO[s!.id].means}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-b-xl border-t border-line bg-surface-2/50 px-3.5 py-1.5 text-xs">
          {action}
          <button type="button" onClick={onMore} className={cx(link, 'text-muted hover:text-fg')}>
            Details <ChevronRight aria-hidden className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  )
}


const HAZARD_TONE = { danger: 'text-danger', warn: 'text-warn', muted: 'text-muted' }

/**
 * One race, kept compact: the issue and its stat plate, the branch of steps, and a small bubble under the step you
 * picked (the one you're on by default). Everything else (all proof, suggestions, marking, the log) opens in Details.
 */
export default function Lane({ claim, n, avatarUrl, onCheck, checking = false }: { claim: Claim; n: number; avatarUrl?: string; onCheck: () => void; checking?: boolean }) {
  const done = steps(claim)
  const at = current(done)
  const [picked, setPicked] = useState<number | null>(null)
  const [details, setDetails] = useState(false)
  const shown = picked ?? at
  const issues = hazards(claim)

  return (
    <li className="relative grid animate-fade-up gap-x-5 gap-y-3 rounded-2xl border border-line bg-surface/70 px-5 pt-5 pb-6 shadow-sm shadow-black/5 transition-colors duration-200 focus-within:z-10 hover:z-10 hover:border-line-strong sm:grid-cols-[3rem_1fr] sm:px-6" style={{ animationDelay: `${n * 80}ms` }} data-testid="lane">
      <span aria-hidden className="font-mono text-3xl leading-none font-bold text-line-strong tabular-nums">
        {String(n + 1).padStart(2, '0')}
      </span>

      <div className="min-w-0 sm:border-l sm:border-line/70 sm:pl-5">
        {/* Title and buttons side by side from sm up (the buttons never wrap under a long title); stacked on phones */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <IssueTitle claim={claim} />
          <div className="flex shrink-0 items-center gap-1.5">
            <StatPlate claim={claim} xp={false} />
            <button
              type="button"
              onClick={() => setDetails(true)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-line px-2 text-xs font-semibold text-muted transition-colors hover:border-accent hover:text-accent"
            >
              <PanelRightOpen aria-hidden className="h-3.5 w-3.5" /> Details
            </button>
            <RemoveButton claim={claim} />
          </div>
        </div>

        <div className="mt-6 pr-1">
          <div className="pb-8">
            <Branch claim={claim} done={done} at={at} picked={shown} onPick={(i) => setPicked(i === at ? null : i)} avatarUrl={avatarUrl} />
          </div>
          <StepBubble claim={claim} done={done} at={at} picked={shown} onCheck={onCheck} checking={checking} onMore={() => setDetails(true)} />
        </div>

        {issues.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {issues.map((h) => (
              <li key={h.text} role={h.tone === 'muted' ? undefined : 'alert'} className={cx('flex items-center gap-1.5 text-xs', HAZARD_TONE[h.tone])}>
                {h.tone === 'muted' ? <CircleAlert aria-hidden className="h-3.5 w-3.5" /> : <TriangleAlert aria-hidden className="h-3.5 w-3.5" />}
                {h.text}
              </li>
            ))}
          </ul>
        )}
      </div>

      {details && <RaceDetails claim={claim} onClose={() => setDetails(false)} />}
    </li>
  )
}
