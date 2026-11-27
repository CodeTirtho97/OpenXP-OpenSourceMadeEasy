import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deletePreset, fetchPresets, savePreset } from '../api/feed'
import type { ViewParams } from '../hooks/useViewParams'
import UpgradePrompt from './UpgradePrompt'

const RECENT_KEY = 'openxp.recentFilters'
const MAX_RECENT = 5

// localStorage can be missing or throw (private mode, blocked storage): never let that break the page
function readRecent(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, MAX_RECENT) : []
  } catch {
    return []
  }
}
function writeRecent(list: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    /* ignore */
  }
}

/** "tiers: EASY · labels: bug" */
export function describeView(query: string): string {
  const parts: string[] = []
  new URLSearchParams(query).forEach((v, k) => parts.push(`${k}: ${v}`))
  return parts.join(' · ') || 'no filters'
}

/** Recent filter combinations (this browser) and named presets (server, Pro). */
export default function SavedFilters({ view }: { view: ViewParams }) {
  const queryClient = useQueryClient()
  const [recent, setRecent] = useState(readRecent)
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

  // Remember the last few filter combinations
  useEffect(() => {
    if (!view.viewQuery) return
    setRecent((prev) => {
      const next = [view.viewQuery, ...prev.filter((q) => q !== view.viewQuery)].slice(0, MAX_RECENT)
      writeRecent(next)
      return next
    })
  }, [view.viewQuery])

  return (
    <div className="space-y-2 text-xs">
      {recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-slate-500">Recent:</span>
          {recent.map((q) => (
            <button key={q} type="button" onClick={() => view.applyView(q)} className="rounded-full border border-slate-300 px-2 py-0.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
              {describeView(q)}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1">
        <span className="text-slate-500">Presets:</span>
        {(presets.data?.presets ?? []).map((p) => (
          <span key={p.name} className="inline-flex items-center rounded-full border border-indigo-300 dark:border-indigo-800">
            <button type="button" onClick={() => view.applyView(p.query)} className="px-2 py-0.5 hover:underline" title={describeView(p.query)}>
              {p.name}
            </button>
            <button type="button" aria-label={`Delete preset ${p.name}`} onClick={() => remove.mutate(p.name)} className="px-1.5 text-slate-500 hover:text-rose-600">
              ×
            </button>
          </span>
        ))}
        <form
          className="inline-flex gap-1"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) save.mutate()
          }}
        >
          <input aria-label="Preset name" placeholder="Name these filters…" value={name} onChange={(e) => setName(e.target.value)} className="w-40 rounded-md border border-slate-300 bg-white px-2 py-0.5 dark:border-slate-700 dark:bg-slate-900" />
          <button type="submit" disabled={!name.trim() || save.isPending} className="rounded-md border border-slate-300 px-2 py-0.5 disabled:opacity-40 dark:border-slate-700">
            Save filters
          </button>
        </form>
      </div>
      <UpgradePrompt error={save.error} />
    </div>
  )
}
