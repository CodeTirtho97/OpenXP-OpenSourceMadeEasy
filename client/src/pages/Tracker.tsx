import { useEffect, useState, type ComponentType } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ArrowRight, CircleDot, Compass, Flag, Flame, MousePointerClick, ShieldAlert, Trophy, type LucideProps } from 'lucide-react'
import { checkClaims, fetchClaims } from '../api/claims'
import { fetchPrs } from '../api/prs'
import Skeleton from '../components/dashboard/Skeleton'
import Lane, { IssueTitle, RemoveButton } from '../components/tracker/Lane'
import TrackerHero from '../components/tracker/TrackerHero'
import TrackerGuide from '../components/tracker/TrackerGuide'
import TrophyShelf from '../components/tracker/TrophyShelf'
import { EmptyBranchArt } from '../components/tracker/art'
import Reveal from '../components/ui/Reveal'
import { buttonClass } from '../components/ui/buttonClass'
import { useMe } from '../hooks/useMe'
import type { Claim } from '../types/claims'
import { cx } from '../utils/cx'

type Tab = 'racing' | 'finished' | 'retired'
const TABS: { id: Tab; label: string; icon: ComponentType<LucideProps> }[] = [
  { id: 'racing', label: 'Racing', icon: Flame },
  { id: 'finished', label: 'Finished', icon: Trophy },
  { id: 'retired', label: 'Retired', icon: Flag },
]
const isTab = (t: string | null): t is Tab => TABS.some((x) => x.id === t)

/** Nothing racing yet: a branch waiting to fork off main. */
function NoRaces() {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <EmptyBranchArt />
      <p className="mt-4 text-lg font-semibold">No races yet</p>
      <p className="mt-1 text-sm text-muted">Claim an issue on Explore to start one.</p>
      <Link to="/explore" className={buttonClass('primary', 'md', 'group mt-5')}>
        <Compass aria-hidden className="h-4 w-4" />
        Explore issues
        <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
      </Link>
    </div>
  )
}

/** Closed claims, kept for the record: a plain list, nothing to do but remove them. */
function Retired({ claims }: { claims: Claim[] }) {
  if (claims.length === 0) return <p className="py-10 text-center text-sm text-muted">Nothing retired. Issues closed without a merge land here.</p>
  return (
    <ul className="divide-y divide-dashed divide-line-strong">
      {claims.map((c) => (
        <li key={c.id} className="flex items-start justify-between gap-4 py-4 opacity-80 transition-opacity hover:opacity-100" data-testid="retired">
          <IssueTitle claim={c} />
          <RemoveButton claim={c} />
        </li>
      ))}
    </ul>
  )
}

/**
 * The Tracker: every issue you claim is a race to a merged PR, step by step, each step backed by what GitHub shows.
 * Hero (slots, XP on the line, sync) → tabs: Racing (one lane per claim), Finished (trophy shelf), Retired.
 * The tab lives in the URL (?tab=finished), so other pages can link straight to it.
 */
export default function Tracker() {
  const { me } = useMe()
  const queryClient = useQueryClient()
  const claims = useQuery({ queryKey: ['claims'], queryFn: fetchClaims })
  // Look on GitHub for proof of each step when the page opens (the server skips claims checked in the last 15 min)
  const check = useMutation({
    mutationFn: (force: boolean) => checkClaims(force),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['claims'] }),
  })
  const { mutate: runCheck } = check
  useEffect(() => runCheck(false), [runCheck])
  const [guide, setGuide] = useState(false)
  const prs = useQuery({ queryKey: ['prs'], queryFn: fetchPrs })
  const [params, setParams] = useSearchParams()
  const tab: Tab = isTab(params.get('tab')) ? (params.get('tab') as Tab) : 'racing'
  const pick = (t: Tab) => setParams(t === 'racing' ? {} : { tab: t }, { replace: true })

  const all = claims.data?.claims ?? []
  const racing = all.filter((c) => c.state !== 'MERGED' && c.state !== 'CLOSED')
  const retired = all.filter((c) => c.state === 'CLOSED')
  const merged = (prs.data?.prs ?? []).filter((p) => p.state === 'MERGED').sort((a, b) => Date.parse(b.mergedAt ?? '') - Date.parse(a.mergedAt ?? ''))
  // Open PRs that aren't part of a race (opened without claiming the issue here)
  const strayPrs = (prs.data?.prs ?? []).filter((p) => p.state === 'OPEN' && !p.claimId)
  const counts: Record<Tab, number> = { racing: racing.length, finished: merged.length, retired: retired.length }

  return (
    <div className="flex flex-col gap-[clamp(2.5rem,5vw,4rem)]">
      <TrackerHero
        active={claims.data?.active ?? 0}
        limit={claims.data?.limit ?? null}
        onTheLine={racing.reduce((t, c) => t + c.expectedPoints, 0)}
        finished={merged.length}
        xpWon={merged.reduce((t, p) => t + p.pointsAwarded, 0)}
        lastSync={prs.data?.lastSyncAt ?? null}
        checking={check.isPending}
        onGuide={() => setGuide(true)}
      />
      {guide && <TrackerGuide onClose={() => setGuide(false)} />}

      <Reveal early as="section">
        <div aria-label="Your races">
          {/* A segmented switch: the active tab is a raised chip */}
          <div role="tablist" aria-label="Races" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-line bg-surface-2/60 p-1">
            {TABS.map((t) => {
              const on = tab === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`tab-${t.id}`}
                  aria-selected={on}
                  aria-controls={`panel-${t.id}`}
                  onClick={() => pick(t.id)}
                  className={cx(
                    'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold whitespace-nowrap transition-all duration-200',
                    on ? 'bg-surface text-fg shadow-sm shadow-black/20 ring-1 ring-line-strong' : 'text-muted hover:bg-surface/50 hover:text-fg',
                  )}
                >
                  <t.icon aria-hidden className={cx('h-4 w-4 transition-colors', on && 'text-accent')} />
                  {t.label}
                  <span className={cx('min-w-5 rounded-md px-1.5 text-center font-mono text-[11px] transition-colors', on ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted')}>
                    {counts[t.id]}
                  </span>
                </button>
              )
            })}
          </div>

          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="pt-4">
            {(claims.isError || prs.isError) && (
              <p role="alert" className="flex items-center gap-2 py-6 text-sm text-danger">
                <ShieldAlert aria-hidden className="h-4 w-4" /> Couldn't load your races.
                <button
                  type="button"
                  onClick={() => {
                    claims.refetch()
                    prs.refetch()
                  }}
                  className="font-semibold underline"
                >
                  Try again
                </button>
              </p>
            )}

            {claims.isPending && (
              <ul aria-label="Loading your races…" className="space-y-4 py-4">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} as="li" className="h-28" />
                ))}
              </ul>
            )}

            {tab === 'racing' && claims.data && (
              <>
                {racing.length === 0 ? (
                  <NoRaces />
                ) : (
                  <>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 py-3 text-sm text-muted">
                    <MousePointerClick aria-hidden className="h-4 w-4 text-accent" />
                    Tap a step to see where it stands. Details has the proof, tips and the full log.
                  </p>
                  <ol className="space-y-4">
                    {racing.map((c, i) => (
                      <Lane key={c.id} claim={c} n={i} avatarUrl={me?.avatarUrl} onCheck={() => check.mutate(true)} checking={check.isPending} />
                    ))}
                  </ol>
                  </>
                )}
                {strayPrs.length > 0 && (
                  <div className="mt-6 border-t border-line pt-6">
                    <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// also in review</p>
                    <ul className="mt-3 space-y-2 text-sm">
                      {strayPrs.map((pr) => (
                        <li key={pr.id} className="flex flex-wrap items-center gap-2">
                          <CircleDot aria-hidden className={cx('h-4 w-4', pr.reviewState === 'CHANGES_REQUESTED' ? 'text-warn' : 'text-accent')} />
                          <a href={pr.url} target="_blank" rel="noreferrer" className="font-semibold hover:text-accent">
                            {pr.title}
                          </a>
                          <span className="font-mono text-[11px] text-muted">
                            {pr.repoFullName}#{pr.number}
                          </span>
                          {pr.reviewState === 'CHANGES_REQUESTED' && <span className="text-xs font-semibold text-warn">changes asked</span>}
                          {pr.reviewState === 'APPROVED' && <span className="text-xs font-semibold text-success">approved</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}

            {tab === 'finished' && prs.data && <TrophyShelf merged={merged} />}
            {tab === 'retired' && claims.data && <Retired claims={retired} />}
          </div>
        </div>
      </Reveal>
    </div>
  )
}
