import type { ReactNode } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Ban, Gift, Layers, Star, TrendingDown, Zap } from 'lucide-react'
import { previewPoints } from '../../api/scoring'
import { TIERS, TIER_LABEL, type LevelsResponse, type PreviewRequest, type Tier } from '../../types/scoring'
import { cx } from '../../utils/cx'
import { fieldClass } from '../ui/fieldClass'
import Toggle from '../ui/Toggle'
import { STAGE, bandIndex, capText, sliderToStars, starsToSlider } from './shared'

const PRESETS = [
  { label: 'Tiny repo', stars: 50 },
  { label: 'Typical', stars: 1000 },
  { label: 'Popular', stars: 8000 },
]
const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toFixed(1))

type Tone = (typeof STAGE)[keyof typeof STAGE]

/** One stage of the pipeline: a numbered node on the pipe, a title, what it does to the number, and its controls. */
function Stage({ id, n, tone, icon: Icon, title, op, value, dim, children }: { id: string; n: number; tone: Tone; icon: typeof Zap; title: string; op: ReactNode; value: ReactNode; dim?: boolean; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cx('relative scroll-mt-24 pl-14 transition-opacity', dim && 'opacity-45')}>
      <span className={cx('absolute top-0 left-0 grid h-10 w-10 place-items-center rounded-xl border-2 bg-surface', tone.border, tone.text)}>
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 id={`${id}-title`} className="font-bold">
          <span className="mr-1.5 font-mono text-xs text-muted">0{n}</span>
          {title}
        </h3>
        <span className={cx('rounded-md px-2 py-0.5 font-mono text-xs font-bold', tone.soft, tone.text)}>{op}</span>
        <span className="ml-auto font-mono text-sm text-muted" aria-hidden>
          → <span className="font-bold text-fg">{value}</span>
        </span>
      </div>
      <div className="mt-3 rounded-2xl border border-line bg-surface p-4">{children}</div>
    </section>
  )
}

/** The points calculator, drawn as a pipeline: each stage shows what it does to the number. Totals come from the server. */
export default function XpEngine({ config, form, onChange }: { config: LevelsResponse; form: PreviewRequest; onChange: (f: PreviewRequest) => void }) {
  const levels = config.levels.levels
  const bands = config.scoring.repoMultipliers
  const set = <K extends keyof PreviewRequest>(key: K, value: PreviewRequest[K]) => onChange({ ...form, [key]: value })

  const { data, isError } = useQuery({ queryKey: ['points-preview', form], queryFn: () => previewPoints(form), placeholderData: keepPreviousData })
  const b = data?.breakdown
  const capped = Boolean(b && b.capsApplied.length > 0)
  // Running value after each stage
  const v1 = b?.base ?? 0
  const v2 = v1 * (b?.multiplier ?? 1)
  const v3 = v2 * (b?.belowLevelFactor ?? 1)
  const bonusSum = b?.bonuses.reduce((t, x) => t + x.points, 0) ?? 0
  const subtotal = v3
  const band = bandIndex(form.stars, bands)
  const issueName = levels.find((l) => l.level === form.issueLevel)?.name

  return (
    <section aria-labelledby="calc-title" className="@container"><div className="grid gap-8 @4xl:grid-cols-[1fr_340px]">
      <div>
        <h2 id="calc-title" className="sr-only">
          Points calculator
        </h2>
        <div className="relative space-y-8">
          {/* The pipe joining the stages */}
          <span aria-hidden className="flow-line absolute top-10 bottom-10 left-4.5 w-1" />

          <Stage id="stage-base" n={1} tone={STAGE.base} icon={Layers} title="The task" op="base" value={fmt(v1)} dim={capped}>
            <p className="text-sm text-muted">Every issue has a level and a difficulty. Together they set its base points.</p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Issue level">
              {levels.map((l) => (
                <button
                  key={l.level}
                  type="button"
                  aria-pressed={form.issueLevel === l.level}
                  aria-label={`Issue level ${l.level} ${l.name}`}
                  title={`L${l.level} ${l.name}`}
                  onClick={() => set('issueLevel', l.level)}
                  className={cx(
                    'h-9 w-9 rounded-lg border font-mono text-sm font-bold transition-all',
                    form.issueLevel === l.level ? 'border-level bg-level text-bg' : 'border-line-strong text-muted hover:border-level hover:text-level',
                  )}
                >
                  {l.level}
                </button>
              ))}
              <span className="ml-2 text-sm text-muted">{issueName}</span>
            </div>
            <fieldset className="mt-3">
              <legend className="sr-only">Issue difficulty</legend>
              <div className="inline-flex rounded-lg border border-line-strong p-0.5">
                {TIERS.map((t: Tier) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={form.tier === t}
                    onClick={() => set('tier', t)}
                    className={cx('rounded-md px-3 py-1 text-sm font-medium transition-colors', form.tier === t ? 'bg-level-soft text-level' : 'text-muted hover:text-fg')}
                  >
                    {TIER_LABEL[t]}
                  </button>
                ))}
              </div>
            </fieldset>
            <p className="mt-3 font-mono text-xs text-muted">
              L{form.issueLevel} {TIER_LABEL[form.tier]} = <span className="font-bold text-level">{levels.find((l) => l.level === form.issueLevel)?.points[form.tier]} base</span>
            </p>
          </Stage>

          <Stage id="stage-repo" n={2} tone={STAGE.repo} icon={Star} title="Repo size" op={`×${fmt(b?.multiplier ?? 1)}`} value={fmt(v2)} dim={capped}>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={starsToSlider(form.stars)}
                  onChange={(e) => set('stars', sliderToStars(Number(e.target.value)))}
                  aria-label="Repo stars slider"
                  className="w-full accent-accent"
                />
                {/* The bands, with the current one lit */}
                <div className="mt-1 flex gap-1" aria-hidden>
                  {bands.map((m, i) => (
                    <span key={i} className={cx('flex-1 rounded-md py-1 text-center font-mono text-[10px] transition-colors', i === band ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted')}>
                      {m.maxStarsExclusive === null ? `${bands[i - 1].maxStarsExclusive!.toLocaleString()}+` : `<${m.maxStarsExclusive.toLocaleString()}`} · ×{m.multiplier}
                    </span>
                  ))}
                </div>
              </div>
              <label className="flex flex-col gap-1 text-sm">
                Repo stars
                <input className={cx(fieldClass, 'w-28 font-mono')} type="number" min={0} value={form.stars} onChange={(e) => set('stars', Math.max(0, Number(e.target.value) || 0))} />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => set('stars', p.stars)}
                  className={cx('rounded-full border px-2.5 py-0.5 text-xs transition-colors', form.stars === p.stars ? 'border-accent text-accent' : 'border-line-strong text-muted hover:text-fg')}
                >
                  {p.label} ({p.stars.toLocaleString()}★)
                </button>
              ))}
            </div>
          </Stage>

          <Stage id="stage-gap" n={3} tone={STAGE.gap} icon={TrendingDown} title="Level gap" op={`×${fmt(b?.belowLevelFactor ?? 1)}`} value={fmt(v3)} dim={capped}>
            <div className="flex flex-wrap items-end gap-4">
              <label className="flex flex-col gap-1 text-sm">
                Your level
                <select className={fieldClass} value={form.userLevel} onChange={(e) => set('userLevel', Number(e.target.value))}>
                  {levels.map((l) => (
                    <option key={l.level} value={l.level}>{`L${l.level} ${l.name}`}</option>
                  ))}
                </select>
              </label>
              <p className="pb-1.5 text-sm text-muted">
                {b?.belowLevel ? (
                  <>
                    The issue (L{form.issueLevel}) is <strong className="text-warn">below your level</strong>, so it counts for less.
                  </>
                ) : (
                  <>The issue is at or above your level: full points.</>
                )}
              </p>
            </div>
          </Stage>

          <Stage id="stage-bonus" n={4} tone={STAGE.bonus} icon={Gift} title="Bonuses" op={`+${fmt(bonusSum)}`} value={fmt(subtotal + bonusSum)} dim={capped}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Toggle checked={form.firstInOrg} onChange={(v) => set('firstInOrg', v)} hint={`+${config.scoring.bonusFirstPrInNewOrg} the first time you contribute to an organisation`}>
                My first PR to this organisation
              </Toggle>
              <label className="flex flex-col gap-1 text-sm">
                This is my…
                <select className={fieldClass} value={form.mergedInRepo} onChange={(e) => set('mergedInRepo', Number(e.target.value))}>
                  <option value={0}>1st merged PR in this repo</option>
                  <option value={1}>2nd merged PR in this repo</option>
                  <option value={2}>3rd or later merged PR in this repo</option>
                </select>
                <span className="text-xs text-muted">The 2nd merged PR in a repo earns its base points again.</span>
              </label>
            </div>
          </Stage>

          <Stage id="stage-limit" n={5} tone={STAGE.limit} icon={Ban} title="Limits" op={capped ? '= 0' : 'none hit'} value={capped ? '0' : 'ok'}>
            <p className="text-sm text-muted">Fair-play rules. If one applies, the PR scores 0 (it is still tracked).</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Toggle checked={form.docsOnly} onChange={(v) => set('docsOnly', v)} hint="README and .md files only">
                Docs-only change (README, .md files)
              </Toggle>
              <div className="space-y-3">
                <Toggle checked={form.isPractice} onChange={(v) => set('isPractice', v)} hint={`A flat ${config.scoring.practiceRepoPoints} XP, once`}>
                  It's the practice repo (first-contributions)
                </Toggle>
                {form.isPractice && (
                  <Toggle checked={form.practiceAlreadyScored} onChange={(v) => set('practiceAlreadyScored', v)}>
                    I already scored in the practice repo
                  </Toggle>
                )}
              </div>
              {form.tier === 'EASY' && (
                <label className="flex flex-col gap-1 text-sm sm:col-span-2">
                  Easy PRs already merged in this repo at my level
                  <input className={cx(fieldClass, 'w-24 font-mono')} type="number" min={0} max={20} value={form.easyInRepoAtLevel} onChange={(e) => set('easyInRepoAtLevel', Math.max(0, Number(e.target.value) || 0))} />
                </label>
              )}
            </div>
          </Stage>
        </div>
      </div>

      {/* Output: the receipt */}
      <aside aria-live="polite" className="@4xl:sticky @4xl:top-0 @4xl:self-start">
        <div className="overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-xl shadow-black/10">
          <div className="h-1 bg-linear-to-r from-level via-accent to-success" />
          <div className="p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">This PR would earn</p>
            {isError && (
              <p role="alert" className="mt-3 text-sm text-danger">
                Couldn't calculate. Is the server running?
              </p>
            )}
            {!data && !isError && <p className="mt-3 font-mono text-sm text-muted">Calculating…</p>}
            {data && b && (
              <>
                <p className="mt-1 flex items-center gap-2 font-mono text-5xl font-bold text-xp tabular-nums" data-testid="points">
                  <Zap aria-hidden className="h-8 w-8 fill-current" />
                  <span key={data.points} className="animate-pop">
                    {data.points}
                  </span>
                  <span className="text-2xl">XP</span>
                </p>

                <dl className="mt-5 space-y-2 border-t border-dashed border-line-strong pt-4 font-mono text-[13px]" data-testid="receipt">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">
                      Base points (L{form.issueLevel} {TIER_LABEL[form.tier]})
                    </dt>
                    <dd className="font-bold text-level tabular-nums">{b.base}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Repo size ({form.stars.toLocaleString()}★)</dt>
                    <dd className="font-bold text-accent tabular-nums">× {b.multiplier}</dd>
                  </div>
                  {b.belowLevel && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Below your level</dt>
                      <dd className="font-bold text-warn tabular-nums">× {b.belowLevelFactor}</dd>
                    </div>
                  )}
                  {!capped && (
                    <div className="flex justify-between gap-3 border-t border-line pt-2">
                      <dt className="text-muted">Subtotal</dt>
                      <dd className="tabular-nums">{Math.round(subtotal)}</dd>
                    </div>
                  )}
                  {b.bonuses.map((bonus) => (
                    <div key={bonus.name} className="flex justify-between gap-3 text-success">
                      <dt>{bonus.name}</dt>
                      <dd className="font-bold tabular-nums">+ {bonus.points}</dd>
                    </div>
                  ))}
                </dl>

                {b.capsApplied.map((code) => (
                  <p key={code} className="mt-4 flex gap-2 rounded-xl border border-danger/30 bg-danger-soft p-3 text-sm text-fg">
                    <Ban aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                    {capText(code, config.scoring)}
                  </p>
                ))}

                {!capped && (
                  <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2 font-mono text-xs text-muted" aria-hidden>
                    <span className="text-level">{b.base}</span>
                    {b.multiplier !== 1 && <span className="text-accent"> × {b.multiplier}</span>}
                    {b.belowLevel && <span className="text-warn"> × {b.belowLevelFactor}</span>}
                    {b.bonuses.map((x) => (
                      <span key={x.name} className="text-success">
                        {' '}
                        + {x.points}
                      </span>
                    ))}{' '}
                    = <span className="font-bold text-xp">{data.points}</span>
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </aside>
      </div>
    </section>
  )
}
