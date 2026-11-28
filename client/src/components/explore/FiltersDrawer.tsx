import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { ViewParams } from '../../hooks/useViewParams'
import type { FeedResponse } from '../../types/feed'
import FeedFilters from '../FeedFilters'
import SavedFilters from '../SavedFilters'

/**
 * "All filters": the deeper filters in a centred window that fits the screen (header and footer stay put, the middle
 * scrolls). Two columns, the issue and the repo, then saved and recent filters. Changes apply to the list at once.
 * Closes with ✕, Escape, a click outside, or "Show N issues".
 */
export default function FiltersDrawer({
  view,
  facets,
  userLevel,
  total,
  onClose,
}: {
  view: ViewParams
  facets: FeedResponse['facets'] | undefined
  userLevel: number
  total: number | null
  onClose: () => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden' // the page stays put behind the window
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6">
      <div className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="All filters"
        tabIndex={-1}
        className="relative flex max-h-[88vh] w-full max-w-4xl animate-modal-in flex-col overflow-hidden rounded-3xl border border-line-strong bg-surface shadow-2xl shadow-black/40 outline-none"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line bg-surface-2/40 px-6 py-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// all filters</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight">Narrow down the missions</h2>
            <p className="text-xs text-muted">Changes apply right away and never use a scan.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
          <FeedFilters view={view} facets={facets} userLevel={userLevel} />
          <div className="mt-8 border-t border-dashed border-line pt-6">
            <SavedFilters view={view} />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line bg-surface-2/40 px-6 py-3">
          <button type="button" onClick={view.clearView} className="text-sm font-semibold text-muted hover:text-danger">
            Clear all filters
          </button>
          <button type="button" onClick={onClose} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
            {total === null ? 'Show results' : `Show ${total.toLocaleString()} issue${total === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
