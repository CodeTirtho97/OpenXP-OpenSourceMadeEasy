import { X } from 'lucide-react'
import type { ViewParams } from '../../hooks/useViewParams'
import { filterChips } from '../../utils/filterLabels'

/** The filters in use, each removable in one click, with a way to clear them all. */
export default function ActiveFilters({ view }: { view: ViewParams }) {
  const chips = filterChips(view.viewQuery)
  if (chips.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters" role="group">
      {chips.map((c) => (
        <button
          key={`${c.key}=${c.value}`}
          type="button"
          aria-label={`Remove filter ${c.label}`}
          onClick={() => (c.list ? view.toggleInList(c.key, c.value) : view.set(c.key, null))}
          className="group inline-flex animate-pop items-center gap-1 rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent transition-colors hover:border-danger/50 hover:bg-danger-soft hover:text-danger"
        >
          {c.label}
          <X aria-hidden className="h-3 w-3 opacity-60 group-hover:opacity-100" />
        </button>
      ))}
      <button type="button" onClick={view.clearView} className="ml-1 text-xs font-semibold text-muted underline-offset-2 hover:text-fg hover:underline">
        Clear all
      </button>
    </div>
  )
}
