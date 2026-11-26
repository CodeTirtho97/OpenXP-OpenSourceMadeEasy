import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { previewPoints } from '../api/scoring'
import { TIERS, TIER_LABEL, type LevelsResponse, type PreviewRequest, type Tier } from '../types/scoring'

const PRESETS = [
  { label: 'Tiny repo', stars: 50 },
  { label: 'Typical', stars: 1000 },
  { label: 'Popular', stars: 8000 },
]

function capText(code: string, scoring: LevelsResponse['scoring']): string {
  if (code === 'NOT_MERGED') return 'Only merged PRs earn XP.'
  if (code.startsWith('DOCS_ONLY_ABOVE_LEVEL'))
    return `Docs-only PRs stop earning XP once you pass Level ${scoring.docsOnlyMaxUserLevel} (they are still tracked).`
  if (code === 'EASY_PER_REPO_CAP')
    return `Easy tasks stop earning XP after ${scoring.maxEasyPerRepoPerLevel} PRs in the same repo at your level.`
  if (code === 'PRACTICE_REPO_CAP') return 'The practice repo only earns XP once.'
  return code
}

const field = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900'

export default function PointsCalculator({ config }: { config: LevelsResponse }) {
  const levels = config.levels.levels
  const [form, setForm] = useState<PreviewRequest>({
    userLevel: 2,
    issueLevel: 2,
    tier: 'MEDIUM',
    stars: 1000,
    firstInOrg: false,
    mergedInRepo: 0,
    easyInRepoAtLevel: 0,
    docsOnly: false,
    isPractice: false,
    practiceAlreadyScored: false,
  })
  const set = <K extends keyof PreviewRequest>(key: K, value: PreviewRequest[K]) => setForm((f) => ({ ...f, [key]: value }))

  const { data, isError } = useQuery({
    queryKey: ['points-preview', form],
    queryFn: () => previewPoints(form),
    placeholderData: keepPreviousData,
  })

  const b = data?.breakdown
  const subtotal = b ? b.base * b.multiplier * b.belowLevelFactor : 0

  return (
    <section aria-labelledby="calc-title" className="grid gap-6 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
      <div className="space-y-4">
        <h2 id="calc-title" className="text-lg font-bold">Points calculator</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Pretend a PR just got merged. What would it be worth?</p>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Your level
            <select className={field} value={form.userLevel} onChange={(e) => set('userLevel', Number(e.target.value))}>
              {levels.map((l) => (
                <option key={l.level} value={l.level}>{`L${l.level} ${l.name}`}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Issue level
            <select className={field} value={form.issueLevel} onChange={(e) => set('issueLevel', Number(e.target.value))}>
              {levels.map((l) => (
                <option key={l.level} value={l.level}>{`L${l.level} ${l.name}`}</option>
              ))}
            </select>
          </label>
        </div>

        <fieldset>
          <legend className="mb-1 text-sm">Issue difficulty</legend>
          <div className="inline-flex overflow-hidden rounded-md border border-slate-300 dark:border-slate-700">
            {TIERS.map((t: Tier) => (
              <button
                key={t}
                type="button"
                aria-pressed={form.tier === t}
                onClick={() => set('tier', t)}
                className={`px-3 py-1.5 text-sm ${form.tier === t ? 'bg-indigo-600 text-white' : 'bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800'}`}
              >
                {TIER_LABEL[t]}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="flex flex-col gap-1 text-sm">
            Repo stars
            <input
              className={field}
              type="number"
              min={0}
              value={form.stars}
              onChange={(e) => set('stars', Math.max(0, Number(e.target.value) || 0))}
            />
          </label>
          <div className="mt-2 flex gap-2">
            {PRESETS.map((p) => (
              <button key={p.label} type="button" onClick={() => set('stars', p.stars)} className="rounded-full border border-slate-300 px-2.5 py-0.5 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                {p.label} ({p.stars.toLocaleString()}★)
              </button>
            ))}
          </div>
        </div>

        <label className="flex flex-col gap-1 text-sm">
          This is my…
          <select className={field} value={form.mergedInRepo} onChange={(e) => set('mergedInRepo', Number(e.target.value))}>
            <option value={0}>1st merged PR in this repo</option>
            <option value={1}>2nd merged PR in this repo</option>
            <option value={2}>3rd or later merged PR in this repo</option>
          </select>
        </label>

        {form.tier === 'EASY' && (
          <label className="flex flex-col gap-1 text-sm">
            Easy PRs already merged in this repo at my level
            <input className={field} type="number" min={0} max={20} value={form.easyInRepoAtLevel} onChange={(e) => set('easyInRepoAtLevel', Math.max(0, Number(e.target.value) || 0))} />
          </label>
        )}

        <div className="space-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.firstInOrg} onChange={(e) => set('firstInOrg', e.target.checked)} />
            My first PR to this organisation
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.docsOnly} onChange={(e) => set('docsOnly', e.target.checked)} />
            Docs-only change (README, .md files)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.isPractice} onChange={(e) => set('isPractice', e.target.checked)} />
            It's the practice repo (first-contributions)
          </label>
          {form.isPractice && (
            <label className="ml-6 flex items-center gap-2">
              <input type="checkbox" checked={form.practiceAlreadyScored} onChange={(e) => set('practiceAlreadyScored', e.target.checked)} />
              I already scored in the practice repo
            </label>
          )}
        </div>
      </div>

      <div aria-live="polite" className="rounded-lg bg-slate-50 p-4 dark:bg-slate-950">
        {isError && <p role="alert" className="text-sm text-rose-600">Couldn't calculate. Is the server running?</p>}
        {!data && !isError && <p className="text-sm text-slate-500">Calculating…</p>}
        {data && b && (
          <>
            <p className="text-sm text-slate-500 dark:text-slate-400">This PR would earn</p>
            <p className="text-5xl font-extrabold tabular-nums text-indigo-600 dark:text-indigo-400" data-testid="points">
              {data.points} <span className="text-2xl">XP</span>
            </p>

            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><dt>Base points (L{form.issueLevel} {TIER_LABEL[form.tier]})</dt><dd className="tabular-nums">{b.base}</dd></div>
              <div className="flex justify-between"><dt>Repo size ({form.stars.toLocaleString()}★)</dt><dd className="tabular-nums">× {b.multiplier}</dd></div>
              {b.belowLevel && (
                <div className="flex justify-between"><dt>Below your level</dt><dd className="tabular-nums">× {b.belowLevelFactor}</dd></div>
              )}
              {b.capsApplied.length === 0 && (
                <div className="flex justify-between border-t border-slate-200 pt-1.5 dark:border-slate-800"><dt>Subtotal</dt><dd className="tabular-nums">{Math.round(subtotal)}</dd></div>
              )}
              {b.bonuses.map((bonus) => (
                <div key={bonus.name} className="flex justify-between text-emerald-700 dark:text-emerald-400"><dt>{bonus.name}</dt><dd className="tabular-nums">+ {bonus.points}</dd></div>
              ))}
            </dl>

            {b.capsApplied.map((code) => (
              <p key={code} className="mt-3 rounded-md bg-amber-50 p-2 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">{capText(code, config.scoring)}</p>
            ))}
          </>
        )}
      </div>
    </section>
  )
}
