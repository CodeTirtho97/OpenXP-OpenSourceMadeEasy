import { useState, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Check, Compass, Crown, Hash, Plus, RefreshCw, Settings2, Sparkles, X } from 'lucide-react'
import { retryUnlessClientError } from '../../api/client'
import { fetchPlans } from '../../api/scoring'
import type { PlanName } from '../../types/user'
import { cx } from '../../utils/cx'
import { languageChoices } from '../../utils/stack'
import TechLogo from '../settings/TechLogo'
import { buttonClass } from '../ui/buttonClass'

const STARS: [number, string][] = [
  [0, 'Any'],
  [10, '10+'],
  [100, '100+'],
  [1000, '1k+'],
  [5000, '5k+'],
]
const TOPIC_IDEAS = ['web', 'cli', 'api', 'react', 'machine-learning', 'devtools', 'game', 'documentation']

export type SearchCost = { free: boolean | undefined; left: number | null; limit: number | null }

/** A small labelled block with a mono label and an optional note on the right. */
function Field({ label, note, children, className }: { label: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="mb-2 flex items-baseline justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">{label}</span>
        {note && <span className="text-[11px] text-muted">{note}</span>}
      </p>
      {children}
    </div>
  )
}

/** One row of mutually exclusive options. */
function Segmented<T extends string | number | null>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-lg border border-line bg-bg p-0.5">
      {options.map(([v, text]) => {
        const on = v === value
        return (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v)}
            className={cx('flex-1 rounded-md px-2 py-1 font-mono text-xs font-semibold transition-all', on ? 'bg-accent text-accent-fg shadow-sm' : 'text-muted hover:text-fg')}
          >
            {text}
          </button>
        )
      })}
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
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="flex min-w-60 flex-1 flex-wrap items-center gap-1.5 rounded-lg border border-line bg-bg px-2.5 py-1.5 transition-colors focus-within:border-accent">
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
      {ideas.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => add(t)}
          className="inline-flex items-center gap-0.5 rounded-md border border-dashed border-line-strong px-1.5 py-1 font-mono text-[11px] text-muted transition-colors hover:border-level hover:text-level"
        >
          <Plus aria-hidden className="h-3 w-3" />
          {t}
        </button>
      ))}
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
}: {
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
  const starValue = STARS.reduce((best, [n]) => (n <= minStars ? n : best), 0)

  return (
    <section aria-labelledby="mission-title" className="scroll-mt-28">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// mission search</p>
      <h2 id="mission-title" className="mt-2 text-3xl font-bold tracking-tight">
        Pick your next <span className="text-accent">mission</span>
      </h2>
      <p className="mt-1 max-w-xl text-sm text-muted">Choose what to scan. Filters for the results sit right above the list.</p>

      <form ref={formRef} onSubmit={onSubmit} aria-label="Search GitHub" className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm shadow-black/5">
        <div className="space-y-6 p-5 sm:p-6">
          <Field
            label="Languages"
            note={
              maxLangs === null ? (
                'as many as you like'
              ) : (
                <span className="font-mono">
                  {languages.length}/{maxLangs} on your plan
                </span>
              )
            }
          >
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
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <span>{mine.length > 0 ? 'Your Settings languages are picked for you.' : 'No languages in your Settings yet.'} Languages you add there show up here too.</span>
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
              <p className="mt-2 inline-flex animate-fade-up items-center gap-1.5 text-xs text-muted">
                <Crown aria-hidden className="h-3.5 w-3.5 text-xp" />
                {proLangs ? `Pro searches up to ${proLangs} languages at once.` : 'Pro searches more languages at once.'}
                <Link to="/plans" className="font-semibold text-xp hover:underline">
                  Compare plans
                </Link>
              </p>
            )}
          </Field>

          <div className="grid gap-5 md:grid-cols-[17rem_1fr]">
            <Field label="Repo size" note="stars">
              <Segmented label="Minimum stars" options={STARS} value={starValue} onChange={setMinStars} />
            </Field>
            <Field label="Repo topics" note="optional">
              <Topics topics={topics} onChange={setTopics} />
              <p className="mt-1.5 text-xs text-muted">The tags a project lists on its GitHub page. Add one to only scan repos tagged with it, or leave empty for all.</p>
            </Field>
          </div>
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
