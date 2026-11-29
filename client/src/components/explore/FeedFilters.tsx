import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'
import type { ViewParams } from '../../hooks/useViewParams'
import type { Facet, FeedResponse } from '../../types/feed'
import { cx } from '../../utils/cx'
import { techName } from '../../utils/stack'
import Toggle from '../ui/Toggle'
import { fieldClass } from '../ui/fieldClass'

/** A titled block with a one-line explanation of what it narrows. */
function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3" aria-label={title}>
      <div>
        <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">{title}</h3>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

/** A checkbox that looks like a chip (the real input stays for screen readers and tests). */
function CheckChip({ checked, onChange, label, children }: { checked: boolean; onChange: () => void; label?: string; children: ReactNode }) {
  return (
    <label className="inline-flex">
      <input type="checkbox" className="peer sr-only" aria-label={label} checked={checked} onChange={onChange} />
      <span className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line px-2.5 py-1 font-mono text-xs font-semibold text-muted transition-colors peer-checked:border-level peer-checked:bg-level-soft peer-checked:text-level peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent hover:border-line-strong hover:text-fg">
        {children}
      </span>
    </label>
  )
}

/** A labelled dropdown on one line. */
function Select({ label, value, onChange, options }: { label: string; value: string | null; onChange: (v: string | null) => void; options: [string, string][] }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <select className={cx(fieldClass, 'w-36 py-1 text-xs')} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">Any</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
}

function NumberField({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      <input className={cx(fieldClass, 'w-full py-1 font-mono text-xs')} type="number" min={0} placeholder="Any" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/** Values found in the current results, with counts. `nameOf` gives a display name (null hides the value). */
function Chips({ title, facets, selected, onToggle, nameOf }: { title: string; facets: Facet[]; selected: string[]; onToggle: (v: string) => void; nameOf?: (v: string) => string | null }) {
  const values = [...new Set([...selected, ...facets.map((f) => f.value)])].filter((v) => !nameOf || nameOf(v) !== null || selected.includes(v))
  if (values.length === 0) return null
  const counts = new Map(facets.map((f) => [f.value, f.count]))
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm">{title}</legend>
      <div className="flex flex-wrap gap-1.5">
        {values.slice(0, 15).map((v) => {
          const on = selected.includes(v)
          return (
            <button
              key={v}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(v)}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs transition-colors',
                on ? 'border-accent bg-accent text-accent-fg' : 'border-line text-muted hover:border-line-strong hover:text-fg',
              )}
            >
              {nameOf?.(v) ?? v}
              {counts.has(v) && <span className={cx('rounded-full px-1 font-mono text-[10px]', on ? 'bg-accent-fg/20' : 'bg-surface-2')}>{counts.get(v)}</span>}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

/**
 * The deeper filters (plan §11.2–11.3), in two columns: the issue, and the repo. Difficulty, kind of work and the sort
 * live in the results bar, and languages, size and topics in the search panel, so none of them repeat here.
 * Everything is stored in the URL and applies to the list at once.
 */
export default function FeedFilters({ view, facets, userLevel }: { view: ViewParams; facets: FeedResponse['facets'] | undefined; userLevel: number }) {
  const showEasier = view.get('showEasier') === 'true'
  const levelChoices = [...(showEasier ? Array.from({ length: userLevel - 1 }, (_, i) => i + 1) : []), userLevel, ...(userLevel < 7 ? [userLevel + 1] : [])]
  const num = (key: string) => (v: string) => view.set(key, v === '' ? null : String(Math.max(0, Number(v) || 0)))

  return (
    <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
      {/* The issue */}
      <div className="space-y-7">
        <Group title="Levels" hint="Your level pays full XP. The next one shows its easy issues as a preview.">
          <div className="flex flex-wrap gap-1.5">
            {levelChoices.map((l) => {
              const preview = l === userLevel + 1 && userLevel !== 1
              return (
                <CheckChip
                  key={l}
                  checked={view.getList('levels').includes(String(l))}
                  onChange={() => view.toggleInList('levels', String(l))}
                  label={preview ? `L${l} (preview, unlocks with XP)` : undefined}
                >
                  L{l}
                  {preview && <Lock aria-hidden className="h-3 w-3" />}
                </CheckChip>
              )
            })}
          </div>
        </Group>

        <Group title="The issue" hint="How fresh, how busy, and how much it pays.">
          <Select
            label="Opened within"
            value={view.get('maxIssueAgeDays')}
            onChange={(v) => view.set('maxIssueAgeDays', v)}
            options={[
              ['7', '7 days'],
              ['30', '30 days'],
              ['90', '90 days'],
              ['365', 'a year'],
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Max comments" value={view.get('maxComments')} onChange={num('maxComments')} />
            <NumberField label="Min XP" value={view.get('minPoints')} onChange={num('minPoints')} />
          </div>
          {facets && <Chips title="Labels" facets={facets.labels} selected={view.getList('labels')} onToggle={(v) => view.toggleInList('labels', v)} />}
        </Group>

        <Group title="Also show" hint="Hidden by default to keep the list clean.">
          <Toggle checked={showEasier} onChange={(v) => view.set('showEasier', v ? 'true' : null)}>
            Easier levels (50% XP)
          </Toggle>
          <Toggle checked={view.get('unassignedNoPr') === 'false'} onChange={(v) => view.set('unassignedNoPr', v ? 'false' : null)}>
            Assigned issues / issues with PRs
          </Toggle>
          <Toggle checked={view.get('showLowHealth') === 'true'} onChange={(v) => view.set('showLowHealth', v ? 'true' : null)}>
            Low-health repos
          </Toggle>
          <Toggle checked={view.get('showClaimed') === 'true'} onChange={(v) => view.set('showClaimed', v ? 'true' : null)}>
            Issues I already track
          </Toggle>
        </Group>
      </div>

      {/* The repo */}
      <div className="space-y-7">
        <Group title="Will it get merged?" hint="Only known for repos with enough reviewed pull requests; the others are left out when these are set.">
          <Select
            label="Maintainers reply within"
            value={view.get('maxReplyHours')}
            onChange={(v) => view.set('maxReplyHours', v)}
            options={[
              ['24', '1 day'],
              ['72', '3 days'],
              ['168', '1 week'],
            ]}
          />
          <Select
            label="PRs merged at least"
            value={view.get('minMergeRate')}
            onChange={(v) => view.set('minMergeRate', v)}
            options={[
              ['0.3', '30%'],
              ['0.5', '50%'],
              ['0.7', '70%'],
            ]}
          />
          <Select
            label="Last commit within"
            value={view.get('pushedWithinDays')}
            onChange={(v) => view.set('pushedWithinDays', v)}
            options={[
              ['7', '7 days'],
              ['30', '30 days'],
            ]}
          />
        </Group>

        <Group title="The repo" hint="Its rules, size and stack, within what you scanned.">
          <Select
            label="Contributing guide"
            value={view.get('hasContributing')}
            onChange={(v) => view.set('hasContributing', v)}
            options={[
              ['true', 'Has one'],
              ['false', "Doesn't have one"],
            ]}
          />
          <Select
            label="AI policy"
            value={view.get('aiPolicy')}
            onChange={(v) => view.set('aiPolicy', v)}
            options={[
              ['NONE', 'No AI rules'],
              ['MENTIONED', 'Mentions AI'],
              ['UNKNOWN', 'Unknown'],
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Min stars" value={view.get('starsMin')} onChange={num('starsMin')} />
            <NumberField label="Max stars" value={view.get('starsMax')} onChange={num('starsMax')} />
          </div>
          {facets && (
            <>
              <Chips title="Main language" facets={facets.languages} selected={view.getList('repoLang')} onToggle={(v) => view.toggleInList('repoLang', v)} />
              <Chips title="Frameworks and tools" facets={facets.tech} selected={view.getList('tech')} onToggle={(v) => view.toggleInList('tech', v)} nameOf={techName} />
              <Chips title="License" facets={facets.licenses} selected={view.getList('licenses')} onToggle={(v) => view.toggleInList('licenses', v)} />
            </>
          )}
        </Group>
      </div>
    </div>
  )
}
