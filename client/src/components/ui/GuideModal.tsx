import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, Check, X, type LucideProps } from 'lucide-react'
import { cx } from '../../utils/cx'

export type GuidePage = { title: string; body: ReactNode }

/**
 * A two-column modal for short guides: the list of pages on the left, one page on the right.
 * Arrow keys turn pages, Escape or a click outside closes it, and focus returns to where it came from.
 * Rendered at the document root, so animated page wrappers can't affect its position.
 */
export default function GuideModal({
  title,
  icon: Icon,
  tone,
  pages,
  page,
  onPage,
  onClose,
  side,
}: {
  title: string
  icon: ComponentType<LucideProps>
  /** Text colour class for the guide's icon */
  tone: string
  pages: GuidePage[]
  page: number
  onPage: (i: number) => void
  /** Shown in the left column for single-page guides (instead of a page list) */
  side?: ReactNode
  onClose: () => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const last = pages.length - 1
  const p = pages[page]
  const multi = pages.length > 1
  // Pages seen so far get a tick in the list
  const [seen, setSeen] = useState<Set<number>>(() => new Set([page]))
  if (!seen.has(page)) setSeen(new Set(seen).add(page))

  // Focus in on open, back out on close; lock the page behind
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [])

  // Each new page starts at its top
  useEffect(() => {
    body.current?.scrollTo?.({ top: 0 })
  }, [page])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      // Don't steal arrows from inputs (sliders, number fields, selects)
      if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea')) return
      if (e.key === 'ArrowRight' && page < last) onPage(page + 1)
      if (e.key === 'ArrowLeft' && page > 0) onPage(page - 1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [page, last, onPage, onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6">
      <div className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative flex h-[min(88vh,780px)] w-full max-w-5xl animate-modal-in flex-col overflow-hidden rounded-3xl border border-line-strong bg-surface shadow-2xl shadow-black/40 outline-none md:flex-row"
      >
        {/* Left: the guide and its pages */}
        <aside className="flex shrink-0 flex-col border-b border-line bg-surface-2/40 p-4 md:w-72 md:border-r md:border-b-0 md:p-6">
          <div className="flex items-center gap-3">
            <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface', tone)}>
              <Icon aria-hidden className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-bold">{title}</p>
              <p className="font-mono text-[11px] text-muted">{multi ? `Page ${page + 1} of ${pages.length}` : 'Interactive'}</p>
            </div>
          </div>

          {!multi && side && <div className="mt-6 hidden md:block">{side}</div>}
          {multi && (
            <ol className="mt-4 flex gap-1.5 md:mt-6 md:flex-col md:gap-1" role="tablist" aria-label="Pages">
              {pages.map((x, i) => {
                const on = i === page
                const done = seen.has(i) && !on
                return (
                  <li key={x.title}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={on}
                      aria-label={`Page ${i + 1}: ${x.title}`}
                      onClick={() => onPage(i)}
                      className={cx('flex w-full items-center gap-3 rounded-xl text-left text-sm transition-colors md:px-3 md:py-2.5', on ? 'md:bg-surface md:shadow-sm' : 'md:hover:bg-surface/60')}
                    >
                      <span
                        className={cx(
                          'grid h-7 w-7 shrink-0 place-items-center rounded-full font-mono text-xs font-bold transition-colors',
                          on ? 'bg-accent text-accent-fg' : done ? 'bg-success-soft text-success' : 'border border-line-strong text-muted',
                        )}
                      >
                        {done ? <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                      </span>
                      <span className={cx('hidden leading-snug md:block', on ? 'font-semibold text-fg' : 'text-muted')}>{x.title}</span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}

          {multi && (
            <div className="mt-auto hidden pt-6 md:block" aria-hidden>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface">
                <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${((page + 1) / pages.length) * 100}%` }} />
              </div>
            </div>
          )}
        </aside>

        {/* Right: one page */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <button type="button" onClick={onClose} aria-label="Close guide" className="absolute top-3 right-3 z-10 grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
            <X aria-hidden className="h-5 w-5" />
          </button>

          <div ref={body} className="@container min-h-0 flex-1 overflow-y-auto px-5 pt-6 pb-8 sm:px-8 sm:pt-8">
            <div key={page} className="animate-fade-up">
              <h2 className="pr-10 text-2xl font-bold tracking-tight sm:text-3xl">{p.title}</h2>
              <div className="mt-4">{p.body}</div>
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-line px-5 py-3.5 sm:px-8">
            <button type="button" onClick={() => onPage(page - 1)} disabled={page === 0} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-fg disabled:invisible">
              <ArrowLeft aria-hidden className="h-4 w-4" /> Back
            </button>
            {multi && <span className="flex-1 text-center font-mono text-[11px] text-muted/60">← → to turn pages</span>}
            {!multi && <span className="flex-1" />}
            {page < last ? (
              <button type="button" onClick={() => onPage(page + 1)} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
                Next <ArrowRight aria-hidden className="h-4 w-4" />
              </button>
            ) : (
              <button type="button" onClick={onClose} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
                Done <Check aria-hidden className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
