import { useState, type ComponentType, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Check, Compass, Crown, Filter, Hash, HeartPulse, Plus, RefreshCw, ScanSearch, Settings2, Sparkles, Star, X, type LucideProps } from 'lucide-react'
import { retryUnlessClientError } from '../../api/client'
import { fetchLevels, fetchPlans } from '../../api/scoring'
import type { ClassifierSummary, ScoringConfig } from '../../types/scoring'
import type { PlanName } from '../../types/user'
import { cx } from '../../utils/cx'
import { languageChoices } from '../../utils/stack'
import type { ViewParams } from '../../hooks/useViewParams'
import { HEALTH_LEVELS, healthUpdate, minHealthOf } from '../../utils/filterLabels'
import TechLogo from '../settings/TechLogo'
import { buttonClass } from '../ui/buttonClass'
import Segmented from '../ui/Segmented'

const STARS: [number, string][] = [
  [0, 'Any'],
  [10, '10+'],
  [100, '100+'],
  [1000, '1k+'],
  [5000, '5k+'],
]
const TOPIC_IDEAS = ['web', 'cli', 'api', 'react', 'machine-learning', 'devtools', 'game', 'documentation']

export type SearchCost = { free: boolean | undefined; left: number | null; limit: number | null }

/**
 * One line of the briefing. Left: number, name, the plain question it answers, and whether it shapes the scan (and so
 * its cost) or only filters what's found (free). Right: the control, then a readout of what the current pick means.
 */
function Row({ n, label, question, kind, children }: { n: string; label: string; question: string; kind: 'scan' | 'filter'; children: ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-3 py-5 sm:grid-cols-[11rem_1fr]">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 sm:block sm:pt-1">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
          <span className="mr-2 text-accent">{n}</span>
          {label}
        </p>
        <p className="text-sm font-semibold sm:mt-1">{question}</p>
        <span
          className={cx(
            'inline-flex items-center gap-1 rounded-full border px-1.5 py-px font-mono text-[9px] font-bold uppercase tracking-wider sm:mt-2',
            kind === 'scan' ? 'border-accent/40 text-accent' : 'border-success/40 bg-success-soft text-success',
          )}
          title={kind === 'scan' ? 'Changing this means a new scan of GitHub' : 'Filters what was already found: never costs a scan'}
        >
          {kind === 'scan' ? <ScanSearch aria-hidden className="h-2.5 w-2.5" /> : <Filter aria-hidden className="h-2.5 w-2.5" />}
          {kind === 'scan' ? 'shapes the scan' : 'free filter'}
        </span>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** What the current pick means, in one plain sentence under the control (it updates as the pick changes). */
function Readout({ icon: Icon, children, testId }: { icon: ComponentType<LucideProps>; children: ReactNode; testId?: string }) {
  return (
    <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted" data-testid={testId} aria-live="polite">
      <Icon aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
      <span>{children}</span>
    </p>
  )
}

/** "Go", "Go and Rust", "Go, Rust and Zig" (or "or"). */
const listOf = (items: string[], and = 'and') => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${and} ${items.at(-1)}`)
const kStars = (n: number) => (n >= 1000 ? `${n / 1000}k` : String(n))

const SIZE_SAYS: Record<number, string> = {
  0: 'Every repo, side projects included.',
  10: 'Skips brand-new experiments.',
  100: 'Established projects with real users.',
  1000: 'Popular projects: more reviewers, and more people competing.',
  5000: 'Big names with the busiest issue queues.',
}

/** What a repo-size pick means, with the XP it pays (from the live scoring config, when loaded). */
function sizeSays(stars: number, multipliers?: ScoringConfig['repoMultipliers']) {
  const low = multipliers?.[0]
  const top = multipliers?.at(-1)
  const topFrom = multipliers && multipliers.length > 1 ? multipliers[multipliers.length - 2].maxStarsExclusive : null
  const lowNote = low?.maxStarsExclusive && stars < low.maxStarsExclusive && low.multiplier !== 1 ? ` Repos under ${kStars(low.maxStarsExclusive)}★ pay ×${low.multiplier} XP.` : ''
  const topNote = top && topFrom ? (stars >= topFrom ? ` Every issue pays ×${top.multiplier} XP.` : ` ×${top.multiplier} XP from ${kStars(topFrom)}★.`) : ''
  return `${SIZE_SAYS[stars] ?? ''}${lowNote}${topNote}`
}

const pct = (n: number) => `${Math.round(n * 100)}%`

/** The four parts of the health score, from the live config: weight, colour and how each is scored. */
function healthParts(h: ClassifierSummary['health']) {
  const half = h.staleRecency === 0.5 ? 'half' : pct(h.staleRecency)
  return [
    { key: 'recency', name: 'Commits', full: 'Recent commits', w: h.weights.recency, tone: 'bg-accent', says: `full marks for a commit in the last ${h.recentDays} days, ${half} up to ${h.staleDays} days, none after that.` },
    {
      key: 'reply',
      name: 'Replies',
      full: 'Reply speed',
      w: h.weights.reply,
      tone: 'bg-level',
      says: `how fast maintainers first answer an issue: full marks right away, none after ${h.replyWindowDays} days. No data yet counts as ${pct(h.unknownReply)}.`,
    },
    { key: 'merge', name: 'Merges', full: 'PRs merged', w: h.weights.merge, tone: 'bg-xp', says: `the share of recent pull requests that got merged. No data yet counts as ${pct(h.unknownMerge)}.` },
    { key: 'community', name: 'Files', full: 'Community files', w: h.weights.community, tone: 'bg-success', says: 'contributing guide, code of conduct, CI checks and a license, a quarter each.' },
  ]
}

/**
 * Repo HP: the 0–100 health score as a bar made of its four parts (widths are their weights), with a notch at the
 * minimum you picked; the stretch below it is hatched out. Point at (or tap, or tab to) a part to read how it's scored.
 */
function HealthBar({ h, floor, hint }: { h: ClassifierSummary['health']; floor: number; hint: string }) {
  const parts = healthParts(h)
  const [active, setActive] = useState<string | null>(null)
  const on = parts.find((p) => p.key === active)
  return (
    <div className="mt-4 max-w-sm">
      <div className="relative">
        <div role="group" aria-label="How repo health is scored" className="flex gap-0.5">
          {parts.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-label={`${p.full}: ${pct(p.w)} of the score`}
              aria-pressed={active === p.key}
              onMouseEnter={() => setActive(p.key)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(p.key)}
              onBlur={() => setActive(null)}
              onClick={() => setActive((a) => (a === p.key ? null : p.key))}
              className="group/part flex min-w-0 flex-col gap-1.5 text-left focus-visible:outline-none"
              style={{ width: pct(p.w) }}
              data-testid={`hp-${p.key}`}
            >
              <span
                className={cx(
                  'block h-3 w-full transition-opacity group-first/part:rounded-l-full group-last/part:rounded-r-full group-focus-visible/part:ring-2 group-focus-visible/part:ring-fg',
                  p.tone,
                  active && active !== p.key && 'opacity-30',
                )}
              />
              <span className={cx('truncate font-mono text-[10px] uppercase tracking-wider', active === p.key ? 'text-fg' : 'text-muted')}>
                {p.name} <span className="opacity-70">{pct(p.w)}</span>
              </span>
            </button>
          ))}
        </div>
        {floor > 0 && (
          <>
            {/* Below your minimum: hatched out */}
            <span
              aria-hidden
              className="pointer-events-none absolute top-0 left-0 h-3 rounded-l-full"
              style={{ width: `${floor}%`, backgroundImage: 'repeating-linear-gradient(-45deg, var(--bg) 0 3px, transparent 3px 6px)', opacity: 0.75 }}
            />
            <span aria-hidden className="pointer-events-none absolute -top-1.5 h-6 w-0.5 -translate-x-1/2 rounded-full bg-fg transition-[left] duration-300" style={{ left: `${floor}%` }} />
          </>
        )}
      </div>
      <p className="mt-2 min-h-10 text-xs leading-relaxed text-muted" aria-live="polite" data-testid="says-health">
        {on ? (
          <>
            <strong className="font-semibold text-fg">
              {on.full} | {pct(on.w)}:
            </strong>{' '}
            {on.says}
          </>
        ) : (
          <>
            {hint} {floor > 0 ? `A repo has to fill its bar past the line.` : ''} <span className="text-fg/80">Point at a part to see how it's scored.</span>
          </>
        )}
      </p>
    </div>
  )
}

/** Topic tags: type one and press Enter (or a comma); suggestions add in one click. */
function Topics({ topics, onChange }: { topics: string[]; onChange: (t: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const add = (raw: string) => {
    const t = raw.trim().replace(/,$/, '').trim().toLowerCase().replace(/\s+/g, '-')
    if (t && !topics.includes(t)) onChange([...topics, t])
    setDraft('')
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && draft.trim()) {
      e.preventDefault()
      add(draft)
    } else if (e.key === 'Backspace' && !draft && topics.length) onChange(topics.slice(0, -1))
  }
  const ideas = TOPIC_IDEAS.filter((t) => !topics.includes(t)).slice(0, 5)
  return (
    <div className="max-w-2xl space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-bg px-2.5 py-1.5 transition-colors focus-within:border-accent">
        <Hash aria-hidden className="h-3.5 w-3.5 text-muted" />
        {topics.map((t) => (
          <span key={t} className="inline-flex animate-pop items-center gap-1 rounded-md bg-level-soft px-1.5 py-0.5 font-mono text-xs text-level">
            {t}
            <button type="button" aria-label={`Remove topic ${t}`} onClick={() => onChange(topics.filter((x) => x !== t))} className="hover:text-fg">
              <X aria-hidden className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          aria-label="Repo topics"
          placeholder={topics.length ? '' : 'e.g. react (press Enter)'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          onBlur={() => add(draft)}
          className="min-w-28 flex-1 bg-transparent text-sm outline-none placeholder:text-muted/70"
        />
      </div>
      {ideas.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">try</span>
          {ideas.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => add(t)}
              className="inline-flex items-center gap-0.5 rounded-md border border-dashed border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-muted transition-colors hover:border-level hover:text-level"
            >
              <Plus aria-hidden className="h-3 w-3" />
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** What pressing the button costs: free when the scan is fresh, else one of today's scans. */
function Cost({ cost, ready }: { cost: SearchCost; ready: boolean }) {
  if (!ready) return <span className="text-muted">Pick a language to start.</span>
  if (cost.free)
    return (
      <span className="inline-flex items-center gap-1.5 text-success">
        <Sparkles aria-hidden className="h-3.5 w-3.5" />
        <span>
          <strong>Free</strong> | someone scanned this recently, results are ready
        </span>
      </span>
    )
  if (cost.limit === null) return <span className="text-muted">Unlimited scans on your plan</span>
  if (cost.left === 0) return <span className="text-warn">Out of scans today | you'll get the latest shared results</span>
  return (
    <span className="text-muted">
      Uses <strong className="text-fg">1 scan</strong> | {cost.left} of {cost.limit} left today
    </span>
  )
}

/**
 * The search panel. Languages, repo size and topics decide what gets scanned on GitHub (may cost a scan);
 * difficulty and last commit filter the results instantly (they're view filters, kept in the URL).
 */
export default function MissionSearch({
  formRef,
  changed,
  plan,
  mine,
  onSaveMine,
  savingMine,
  languages,
  onToggleLang,
  maxLangs,
  minStars,
  setMinStars,
  topics,
  setTopics,
  onSubmit,
  pending,
  cost,
  onRefresh,
  view,
}: {
  /** The results' view filters (the health floor is set here before a search, too) */
  view: ViewParams
  formRef: RefObject<HTMLFormElement | null>
  /** A list is showing and the languages, size or topics differ from it: pressing the button updates it */
  changed: boolean
  plan: PlanName | undefined
  /** The player's languages from Settings: offered first, and new picks can be saved back */
  mine: string[]
  onSaveMine: (langs: string[]) => void
  savingMine: boolean
  languages: string[]
  onToggleLang: (lang: string) => void
  maxLangs: number | null
  minStars: number
  setMinStars: (n: number) => void
  topics: string[]
  setTopics: (t: string[]) => void
  onSubmit: (e: FormEvent) => void
  pending: boolean
  cost: SearchCost
  /** Shown when there are results: scan this search again now */
  onRefresh?: () => void
}) {
  const full = maxLangs !== null && languages.length >= maxLangs
  const plans = useQuery({ queryKey: ['plans-config'], queryFn: fetchPlans, staleTime: Infinity, retry: retryUnlessClientError, enabled: plan === 'free' })
  const proLangs = plans.data?.pro.maxLanguagesPerSearch
  // Exactly the Settings list: the 12 popular languages in the same order, plus any you added in Settings
  const same = (x: string, y: string) => x.toLowerCase() === y.toLowerCase()
  const shown = languageChoices(mine, languages)
  const isMine = (l: string) => mine.some((m) => same(m, l))
  const notSaved = languages.filter((l) => !isMine(l))
  const health = minHealthOf(view.get)
  // The live scoring config (public, cached for good): XP per repo size and how health is scored
  const config = useQuery({ queryKey: ['levels'], queryFn: fetchLevels, staleTime: Infinity, retry: retryUnlessClientError })
  const healthConfig = config.data?.classifier.health
  const starValue = STARS.reduce((best, [n]) => (n <= minStars ? n : best), 0)

  return (
    <section aria-labelledby="mission-title" className="scroll-mt-28">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// mission search</p>
      <h2 id="mission-title" className="mt-2 text-3xl font-bold tracking-tight">
        Pick your next <span className="text-accent">mission</span>
      </h2>
      <p className="mt-1 max-w-xl text-sm text-muted">Four questions brief the scan. The first three decide what's fetched from GitHub; health only filters what comes back.</p>

      <form ref={formRef} onSubmit={onSubmit} aria-label="Search GitHub" className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm shadow-black/5">
        <div className="divide-y divide-dashed divide-line px-5 sm:px-6">
          <Row n="01" label="Languages" question="What do you code in?" kind="scan">
            <fieldset>
              <legend className="sr-only">
                Languages
                {maxLangs !== null && ` (up to ${maxLangs} on your plan)`}
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {shown.map((lang) => {
                  const on = languages.includes(lang)
                  return (
                    <button
                      key={lang}
                      type="button"
                      aria-pressed={on}
                      disabled={!on && full}
                      onClick={() => onToggleLang(lang)}
                      className={cx(
                        'inline-flex items-center gap-1.5 rounded-lg border py-1.5 pr-2.5 pl-2 text-sm font-medium transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-35',
                        on ? 'border-accent bg-accent-soft text-fg ring-1 ring-accent' : 'border-line bg-bg text-muted hover:border-line-strong hover:text-fg',
                      )}
                    >
                      <TechLogo name={lang} className="h-4 w-4" />
                      {lang}
                      {on && <Check aria-hidden className="h-3.5 w-3.5 animate-pop text-accent" />}
                    </button>
                  )
                })}
              </div>
            </fieldset>
            <Readout icon={ScanSearch} testId="says-languages">
              {languages.length === 0 ? (
                'Pick at least one: the scan looks for open, unassigned issues in repos written in it.'
              ) : (
                <>
                  Looks for open, unassigned issues in <strong className="font-semibold text-fg">{listOf(languages)}</strong> repos.
                  {maxLangs !== null && (
                    <span className="font-mono">
                      {' | '}
                      {languages.length}/{maxLangs} on your plan
                    </span>
                  )}
                </>
              )}
            </Readout>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 pl-5.5 text-xs text-muted">
              <span>{mine.length > 0 ? 'Starts from your Settings languages.' : 'No languages in your Settings yet.'}</span>
              <Link to="/settings" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                <Settings2 aria-hidden className="h-3 w-3" /> {mine.length > 0 ? 'Edit them' : 'Add them'}
              </Link>
              {notSaved.length > 0 && (
                <button
                  type="button"
                  disabled={savingMine}
                  onClick={() => onSaveMine(notSaved)}
                  className="inline-flex animate-fade-up items-center gap-1 font-semibold text-fg hover:text-accent disabled:opacity-50"
                >
                  <Plus aria-hidden className="h-3 w-3" />
                  Save {notSaved.join(', ')} to my languages
                </button>
              )}
            </p>
            {full && plan === 'free' && (
              <p className="mt-1.5 flex animate-fade-up items-center gap-1.5 pl-5.5 text-xs text-muted">
                <Crown aria-hidden className="h-3.5 w-3.5 text-xp" />
                {proLangs ? `Pro searches up to ${proLangs} languages at once.` : 'Pro searches more languages at once.'}
                <Link to="/plans" className="font-semibold text-xp hover:underline">
                  Compare plans
                </Link>
              </p>
            )}
          </Row>

          <Row n="02" label="Repo size" question="How big a project?" kind="scan">
            <div className="max-w-sm">
              <Segmented label="Minimum stars" options={STARS} value={starValue} onChange={setMinStars} />
            </div>
            <Readout icon={Star} testId="says-size">
              {sizeSays(starValue, config.data?.scoring.repoMultipliers)}
            </Readout>
          </Row>

          <Row n="03" label="Topics" question="Any theme in mind?" kind="scan">
            <Topics topics={topics} onChange={setTopics} />
            <Readout icon={Hash} testId="says-topics">
              {topics.length === 0 ? (
                'Topics are the tags a repo lists on GitHub. Leave this empty and every repo in your languages is fair game.'
              ) : (
                <>
                  Only repos tagged <strong className="font-semibold text-fg">{listOf(topics, 'or')}</strong>. Each topic is scanned on its own, so adding more finds more, not fewer.
                </>
              )}
            </Readout>
          </Row>

          <Row n="04" label="Repo health" question="How alive should it be?" kind="filter">
            <div className="max-w-sm">
              <Segmented label="Repo health" options={HEALTH_LEVELS.map((h) => [h.value, h.name] as [string, string])} value={health} onChange={(v) => view.setMany(healthUpdate(v))} />
            </div>
            {healthConfig ? (
              <HealthBar h={healthConfig} floor={Number(health)} hint={HEALTH_LEVELS.find((h) => h.value === health)?.hint ?? ''} />
            ) : (
              <Readout icon={HeartPulse} testId="says-health">
                {HEALTH_LEVELS.find((h) => h.value === health)?.hint}
              </Readout>
            )}
          </Row>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2/40 px-5 py-3.5 sm:px-6">
          <div className="text-xs">
            {changed && (
              <p className="mb-1 flex animate-fade-up items-center gap-1.5 font-semibold text-fg" data-testid="search-changed">
                <span aria-hidden className="relative flex h-1.5 w-1.5">
                  <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-70" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-accent" />
                </span>
                Your search changed. Press Find missions to update the list.
              </p>
            )}
            <p data-testid="cost">
              <Cost cost={cost} ready={languages.length > 0} />
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onRefresh && (
              <button type="button" onClick={onRefresh} className={buttonClass('ghost', 'sm')}>
                <RefreshCw aria-hidden className="h-3.5 w-3.5" />
                Scan again
              </button>
            )}
            <button
              type="submit"
              disabled={languages.length === 0 || pending}
              className={buttonClass('primary', 'md', changed ? 'shadow-[0_3px_0_0_color-mix(in_oklab,var(--accent)_55%,black),0_0_22px_-4px_var(--accent)]' : undefined)}
            >
              <Compass aria-hidden className={cx('h-4 w-4', pending && 'animate-spin')} />
              Find missions
            </button>
          </div>
        </div>
      </form>
    </section>
  )
}
