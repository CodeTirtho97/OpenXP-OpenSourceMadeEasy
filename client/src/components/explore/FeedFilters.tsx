import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'
import type { ViewParams } from '../../hooks/useViewParams'
import type { Facet, FeedResponse } from '../../types/feed'
import { cx } from '../../utils/cx'
import { techName } from '../../utils/stack'
import Segmented from '../ui/Segmented'
import Toggle from '../ui/Toggle'
import { fieldClass } from '../ui/fieldClass'
import HealthPicker from './HealthPicker'

/** A section of the panel: a mono heading over a stack of rows. */
function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line pb-2">
        <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">// {title}</h3>
        {hint && <p className="text-[11px] text-muted">{hint}</p>}
      </div>
      <div className="divide-y divide-dashed divide-line">{children}</div>
    </section>
  )
}

/** One filter: its name and a short hint on the left, the control on the right (stacked on phones). */
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-2 py-3.5 sm:grid-cols-[11rem_1fr] sm:items-center">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-[11px] leading-snug text-muted">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** A choice of presets ("Any" clears it), in the same joined switch as the search panel. */
function Choice({ view, k, label, options }: { view: ViewParams; k: string; label: string; options: [string, string][] }) {
  return (
    <div className="max-w-md">
      <Segmented<string | null> label={label} options={[[null, 'Any'], ...options]} value={view.get(k)} onChange={(v) => view.set(k, v)} />
    </div>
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

function NumberField({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string) => void }) {
  return (
    <input
      aria-label={label}
      className={cx(fieldClass, 'w-28 py-1 font-mono text-xs')}
      type="number"
      min={0}
      placeholder={label.startsWith('Max') ? 'no max' : 'Any'}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

/** Values found in the current results, with counts. `nameOf` gives a display name (null hides the value). */
function Chips({ title, facets, selected, onToggle, nameOf }: { title: string; facets: Facet[]; selected: string[]; onToggle: (v: string) => void; nameOf?: (v: string) => string | null }) {
  const values = [...new Set([...selected, ...facets.map((f) => f.value)])].filter((v) => !nameOf || nameOf(v) !== null || selected.includes(v))
  if (values.length === 0) return <p className="text-xs text-muted">Nothing to pick from in this list.</p>
  const counts = new Map(facets.map((f) => [f.value, f.count]))
  return (
    <fieldset>
      <legend className="sr-only">{title}</legend>
      <div className="flex max-h-[4.5rem] flex-wrap gap-1.5 overflow-y-auto">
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
 * The deeper filters, as one column of rows in four sections: the issue, the repo, what's in this list, and what's
 * hidden by default. Single choices are joined switches ("Any" clears them), multi-choices are chips. Difficulty,
 * kind of work and the sort live in the results bar, and languages, size and topics in the search panel, so none
 * of them repeat here. Everything is stored in the URL and applies to the list at once.
 */
export default function FeedFilters({ view, facets, userLevel }: { view: ViewParams; facets: FeedResponse['facets'] | undefined; userLevel: number }) {
  const showEasier = view.get('showEasier') === 'true'
  const levelChoices = [...(showEasier ? Array.from({ length: userLevel - 1 }, (_, i) => i + 1) : []), userLevel, ...(userLevel < 7 ? [userLevel + 1] : [])]
  const num = (key: string) => (v: string) => view.set(key, v === '' ? null : String(Math.max(0, Number(v) || 0)))

  return (
    <div className="space-y-8">
      <Section title="The issue" hint="How fresh, how busy, and what it pays">
        <Row label="Levels" hint="Yours pays full XP; the next one previews its easy issues">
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
        </Row>
        <Row label="Opened within" hint="Newer issues are less likely to be stale">
          <Choice
            view={view}
            k="maxIssueAgeDays"
            label="Opened within"
            options={[
              ['7', '7 days'],
              ['30', '30 days'],
              ['90', '90 days'],
              ['365', '1 year'],
            ]}
          />
        </Row>
        <Row label="Comments" hint="Fewer means less to catch up on">
          <Choice
            view={view}
            k="maxComments"
            label="Max comments"
            options={[
              ['0', 'None'],
              ['2', 'Up to 2'],
              ['5', 'Up to 5'],
              ['10', 'Up to 10'],
            ]}
          />
        </Row>
        <Row label="Pays at least" hint="XP at your level">
          <div className="flex items-center gap-2 text-xs text-muted">
            <NumberField label="Min XP" value={view.get('minPoints')} onChange={num('minPoints')} />
            XP
          </div>
        </Row>
      </Section>

      <Section title="The repo" hint="Reply and merge rates are only known for repos with enough reviewed PRs">
        <Row label="Health" hint="Commits, replies, merges, community files">
          <HealthPicker view={view} labelled={false} explain />
        </Row>
        <Row label="Maintainers reply" hint="Median time to a first reply">
          <Choice
            view={view}
            k="maxReplyHours"
            label="Maintainers reply within"
            options={[
              ['24', '1 day'],
              ['72', '3 days'],
              ['168', '1 week'],
            ]}
          />
        </Row>
        <Row label="PRs merged" hint="Share of recent PRs that got in">
          <Choice
            view={view}
            k="minMergeRate"
            label="PRs merged at least"
            options={[
              ['0.3', '30%+'],
              ['0.5', '50%+'],
              ['0.7', '70%+'],
            ]}
          />
        </Row>
        <Row label="Last commit" hint="How recently someone pushed">
          <Choice
            view={view}
            k="pushedWithinDays"
            label="Last commit within"
            options={[
              ['7', '7 days'],
              ['30', '30 days'],
            ]}
          />
        </Row>
        <Row label="Contributing guide" hint="A how-to for newcomers">
          <Choice
            view={view}
            k="hasContributing"
            label="Contributing guide"
            options={[
              ['true', 'Has one'],
              ['false', 'None'],
            ]}
          />
        </Row>
        <Row label="AI policy" hint="Rules on AI-written code">
          <Choice
            view={view}
            k="aiPolicy"
            label="AI policy"
            options={[
              ['NONE', 'No rules'],
              ['MENTIONED', 'Mentions AI'],
              ['UNKNOWN', 'Unknown'],
            ]}
          />
        </Row>
        <Row label="Stars" hint="Within the size you scanned">
          <div className="flex items-center gap-2 text-xs text-muted">
            <NumberField label="Min stars" value={view.get('starsMin')} onChange={num('starsMin')} />
            to
            <NumberField label="Max stars" value={view.get('starsMax')} onChange={num('starsMax')} />
          </div>
        </Row>
      </Section>

      {facets && (
        <Section title="In this list" hint="Picked from your results, with how many issues each has">
          <Row label="Labels">
            <Chips title="Labels" facets={facets.labels} selected={view.getList('labels')} onToggle={(v) => view.toggleInList('labels', v)} />
          </Row>
          <Row label="Main language">
            <Chips title="Main language" facets={facets.languages} selected={view.getList('repoLang')} onToggle={(v) => view.toggleInList('repoLang', v)} />
          </Row>
          <Row label="Frameworks and tools">
            <Chips title="Frameworks and tools" facets={facets.tech} selected={view.getList('tech')} onToggle={(v) => view.toggleInList('tech', v)} nameOf={techName} />
          </Row>
          <Row label="License">
            <Chips title="License" facets={facets.licenses} selected={view.getList('licenses')} onToggle={(v) => view.toggleInList('licenses', v)} />
          </Row>
        </Section>
      )}

      <Section title="Also show" hint="Hidden by default to keep the list clean">
        <div className="grid gap-x-6 gap-y-3 py-3.5 sm:grid-cols-3">
          <Toggle checked={showEasier} onChange={(v) => view.set('showEasier', v ? 'true' : null)}>
            Easier levels (50% XP)
          </Toggle>
          <Toggle checked={view.get('unassignedNoPr') === 'false'} onChange={(v) => view.set('unassignedNoPr', v ? 'false' : null)}>
            Taken issues (assigned or with a PR)
          </Toggle>
          <Toggle checked={view.get('showClaimed') === 'true'} onChange={(v) => view.set('showClaimed', v ? 'true' : null)}>
            Issues I already track
          </Toggle>
        </div>
      </Section>
    </div>
  )
}
