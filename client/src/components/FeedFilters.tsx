import type { ViewParams } from '../hooks/useViewParams'
import type { Facet, FeedResponse, SortKey } from '../types/feed'
import { TIERS, TIER_LABEL } from '../types/scoring'

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'recommended', label: 'Recommended for you' },
  { value: 'points', label: 'Most XP' },
  { value: 'newest', label: 'Newest' },
  { value: 'active', label: 'Most active repo' },
  { value: 'reply', label: 'Fastest maintainer replies' },
  { value: 'mergeRate', label: 'Highest merge rate' },
  { value: 'competition', label: 'Least competition' },
  { value: 'stars', label: 'Most stars' },
]

const field = 'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900'
const h = 'text-xs font-semibold uppercase tracking-wide text-slate-500'

function Select({ label, value, onChange, options }: { label: string; value: string | null; onChange: (v: string | null) => void; options: [string, string][] }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <select className={field} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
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

function Chips({ title, facets, selected, onToggle }: { title: string; facets: Facet[]; selected: string[]; onToggle: (v: string) => void }) {
  const values = [...new Set([...selected, ...facets.map((f) => f.value)])]
  if (values.length === 0) return null
  const counts = new Map(facets.map((f) => [f.value, f.count]))
  return (
    <fieldset>
      <legend className={h}>{title}</legend>
      <div className="mt-1 flex flex-wrap gap-1">
        {values.slice(0, 15).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={selected.includes(v)}
            onClick={() => onToggle(v)}
            className={`rounded-full border px-2 py-0.5 text-xs ${selected.includes(v) ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'}`}
          >
            {v}
            {counts.has(v) && <span className="ml-1 opacity-70">{counts.get(v)}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

/** The Explore sidebar: sort + every view filter (plan §11.2–11.3). Everything is stored in the URL. */
export default function FeedFilters({ view, facets, userLevel }: { view: ViewParams; facets: FeedResponse['facets'] | undefined; userLevel: number }) {
  const showEasier = view.get('showEasier') === 'true'
  const levelChoices = [...(showEasier ? Array.from({ length: userLevel - 1 }, (_, i) => i + 1) : []), userLevel, ...(userLevel < 7 ? [userLevel + 1] : [])]
  const num = (key: string) => (v: string) => view.set(key, v === '' ? null : String(Math.max(0, Number(v) || 0)))

  return (
    <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900" aria-label="Filters">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Sort by
        <select className={field} value={view.get('sort') ?? 'recommended'} onChange={(e) => view.set('sort', e.target.value === 'recommended' ? null : e.target.value)}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-1.5">
        <p className={h}>Show</p>
        <Toggle label="Easier levels (50% XP)" checked={showEasier} onChange={(v) => view.set('showEasier', v ? 'true' : null)} />
        <Toggle label="Assigned issues / issues with PRs" checked={view.get('unassignedNoPr') === 'false'} onChange={(v) => view.set('unassignedNoPr', v ? 'false' : null)} />
        <Toggle label="Low-health repos" checked={view.get('showLowHealth') === 'true'} onChange={(v) => view.set('showLowHealth', v ? 'true' : null)} />
        <Toggle label="Issues I already track" checked={view.get('showClaimed') === 'true'} onChange={(v) => view.set('showClaimed', v ? 'true' : null)} />
      </div>

      <fieldset>
        <legend className={h}>Difficulty</legend>
        <div className="mt-1 flex flex-wrap gap-3">
          {TIERS.map((t) => (
            <label key={t} className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={view.getList('tiers').includes(t)} onChange={() => view.toggleInList('tiers', t)} />
              {TIER_LABEL[t]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={h}>Level</legend>
        <div className="mt-1 flex flex-wrap gap-3">
          {levelChoices.map((l) => (
            <label key={l} className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={view.getList('levels').includes(String(l))} onChange={() => view.toggleInList('levels', String(l))} />
              L{l}
              {l === userLevel + 1 && userLevel !== 1 && ' 🔒'}
            </label>
          ))}
        </div>
      </fieldset>

      <Chips title="Labels" facets={facets?.labels ?? []} selected={view.getList('labels')} onToggle={(v) => view.toggleInList('labels', v)} />
      <Chips title="Repo language" facets={facets?.languages ?? []} selected={view.getList('repoLang')} onToggle={(v) => view.toggleInList('repoLang', v)} />
      <Chips title="Tech" facets={facets?.tech ?? []} selected={view.getList('tech')} onToggle={(v) => view.toggleInList('tech', v)} />
      <Chips title="License" facets={facets?.licenses ?? []} selected={view.getList('licenses')} onToggle={(v) => view.toggleInList('licenses', v)} />

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Min stars
          <input className={field} type="number" min={0} value={view.get('starsMin') ?? ''} onChange={(e) => num('starsMin')(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Max stars
          <input className={field} type="number" min={0} value={view.get('starsMax') ?? ''} onChange={(e) => num('starsMax')(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Min XP
          <input className={field} type="number" min={0} value={view.get('minPoints') ?? ''} onChange={(e) => num('minPoints')(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Max comments
          <input className={field} type="number" min={0} value={view.get('maxComments') ?? ''} onChange={(e) => num('maxComments')(e.target.value)} />
        </label>
      </div>

      <Select label="Issue opened within" value={view.get('maxIssueAgeDays')} onChange={(v) => view.set('maxIssueAgeDays', v)} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['365', 'a year']]} />
      <Select label="Repo active within" value={view.get('pushedWithinDays')} onChange={(v) => view.set('pushedWithinDays', v)} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} />
      <Select label="Maintainers reply within" value={view.get('maxReplyHours')} onChange={(v) => view.set('maxReplyHours', v)} options={[['24', '1 day'], ['72', '3 days'], ['168', '1 week']]} />
      <Select label="PRs merged at least" value={view.get('minMergeRate')} onChange={(v) => view.set('minMergeRate', v)} options={[['0.3', '30%'], ['0.5', '50%'], ['0.7', '70%']]} />
      <Select label="Contributing guide" value={view.get('hasContributing')} onChange={(v) => view.set('hasContributing', v)} options={[['true', 'Has one'], ['false', "Doesn't have one"]]} />
      <Select label="AI policy" value={view.get('aiPolicy')} onChange={(v) => view.set('aiPolicy', v)} options={[['NONE', 'No AI rules'], ['MENTIONED', 'Mentions AI'], ['UNKNOWN', 'Unknown']]} />

      <button type="button" onClick={view.clearView} className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
        Clear all filters
      </button>
    </aside>
  )
}
