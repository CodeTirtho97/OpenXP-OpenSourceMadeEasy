import { useState, type ComponentType, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowRight, Bookmark, Crown, History, Plus, X, type LucideProps } from 'lucide-react'
import { deletePreset, fetchPresets, savePreset } from '../../api/feed'
import { MAX_RECENT, readRecentFilters } from '../../hooks/useRecentFilters'
import type { ViewParams } from '../../hooks/useViewParams'
import { cx } from '../../utils/cx'
import { describeView } from '../../utils/filterLabels'
import UpgradePrompt from '../plans/UpgradePrompt'
import { fieldClass } from '../ui/fieldClass'

/** One side of the panel: an icon, a title, an optional counter, then its rows. */
function Panel({ icon: Icon, title, count, children }: { icon: ComponentType<LucideProps>; title: string; count?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0" aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
          <Icon aria-hidden className="h-3.5 w-3.5" />
          {title}
        </h3>
        {count !== undefined && <span className="font-mono text-[11px] text-muted">{count}</span>}
      </div>
      {children}
    </section>
  )
}

const row = 'group flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-left transition-all duration-200 hover:-translate-y-px hover:border-line hover:bg-surface-2/60'

/**
 * Saved filter presets (server, Pro) and the last few filter combinations (this browser), side by side.
 * Clicking either puts those filters back in place of the current ones.
 */
export default function SavedFilters({ view }: { view: ViewParams }) {
  const queryClient = useQueryClient()
  const [recent] = useState(readRecentFilters)
  const [name, setName] = useState('')
  const presets = useQuery({ queryKey: ['presets'], queryFn: fetchPresets })
  const save = useMutation({
    mutationFn: () => savePreset({ name: name.trim(), query: view.viewQuery }),
    onSuccess: (data) => {
      queryClient.setQueryData(['presets'], data)
      setName('')
    },
  })
  const remove = useMutation({ mutationFn: deletePreset, onSuccess: (data) => queryClient.setQueryData(['presets'], data) })

  const list = presets.data?.presets ?? []
  const limit = presets.data?.limit
  const proOnly = limit === 0
  const nothingToSave = !view.viewQuery

  return (
    <div className="grid gap-x-10 gap-y-8 md:grid-cols-2" role="region" aria-label="Saved filters">
      <Panel icon={Bookmark} title="Saved presets" count={limit != null && limit > 0 ? `${list.length}/${limit}` : undefined}>
        {proOnly ? (
          <div className="rounded-xl border border-xp/30 bg-xp-soft/40 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Crown aria-hidden className="h-4 w-4 text-xp" /> A Pro feature
            </p>
            <p className="mt-1 text-xs text-muted">Save filter combos under a name and reuse them in one click with Pro.</p>
            <Link to="/plans" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-xp hover:underline">
              Compare plans <ArrowRight aria-hidden className="h-3 w-3" />
            </Link>
          </div>
        ) : (
          <>
            {list.length > 0 ? (
              <ul className="space-y-1">
                {list.map((p) => (
                  <li key={p.name} className="relative">
                    <button type="button" onClick={() => view.applyView(p.query)} aria-label={`Apply preset ${p.name}`} className={cx(row, 'pr-10')}>
                      <Bookmark aria-hidden className="h-4 w-4 shrink-0 text-xp" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold group-hover:text-accent">{p.name}</span>
                        <span className="block truncate text-[11px] text-muted">{describeView(p.query)}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete preset ${p.name}`}
                      onClick={() => remove.mutate(p.name)}
                      className="absolute top-1/2 right-2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                    >
                      <X aria-hidden className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-1 text-xs text-muted">No presets yet. Set some filters, name them, and save.</p>
            )}
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (name.trim() && !nothingToSave) save.mutate()
              }}
            >
              <input aria-label="Preset name" placeholder="Name these filters…" value={name} onChange={(e) => setName(e.target.value)} className={cx(fieldClass, 'min-w-0 flex-1 py-1.5 text-xs')} />
              <button
                type="submit"
                disabled={!name.trim() || nothingToSave || save.isPending}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-40"
              >
                <Plus aria-hidden className="h-3.5 w-3.5" /> Save filters
              </button>
            </form>
            {nothingToSave && <p className="mt-1.5 px-1 text-[11px] text-muted">Set at least one filter to save it.</p>}
            <div className="mt-2 empty:hidden">
              <UpgradePrompt error={save.error} />
            </div>
          </>
        )}
      </Panel>

      <Panel icon={History} title="Recent" count={recent.length > 0 ? `last ${Math.min(recent.length, MAX_RECENT)}` : undefined}>
        {recent.length > 0 ? (
          <ul className="space-y-1">
            {recent.map((q) => {
              const current = q === view.viewQuery
              return (
                <li key={q}>
                  <button type="button" onClick={() => view.applyView(q)} className={cx(row, current && 'border-accent/40 bg-accent-soft/50')}>
                    <History aria-hidden className={cx('h-4 w-4 shrink-0', current ? 'text-accent' : 'text-muted')} />
                    <span className="min-w-0 flex-1 truncate text-sm group-hover:text-accent">{describeView(q)}</span>
                    {current ? (
                      <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-accent">in use</span>
                    ) : (
                      <ArrowRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted opacity-0 transition-all group-hover:translate-x-0.5 group-hover:text-accent group-hover:opacity-100" />
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="px-1 text-xs text-muted">The filter combinations you use show up here, so you can jump back to one.</p>
        )}
      </Panel>
    </div>
  )
}
