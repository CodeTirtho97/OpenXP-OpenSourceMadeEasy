import { useEffect, useRef, useState, type ComponentType } from 'react'
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Check, ChevronDown, Clock, GitMerge, MessageCircle, Sparkles, Star, Users, Zap, type LucideProps } from 'lucide-react'
import type { ViewParams } from '../../hooks/useViewParams'
import { cx } from '../../utils/cx'
import { SORT_OPTIONS, type SortDir } from '../../utils/filterLabels'
import Tooltip from '../ui/Tooltip'

const ICON: Record<string, ComponentType<LucideProps>> = {
  recommended: Sparkles,
  points: Zap,
  newest: Clock,
  active: GitMerge,
  reply: MessageCircle,
  mergeRate: GitMerge,
  competition: Users,
  stars: Star,
}

/**
 * The results' order: a menu of what to sort by (plain names, each with a hint), and one highlighted button for the
 * direction that flips ASC ↔ DESC on each click; its tooltip says what's at the top. Picking a sort always starts
 * ascending. Both live in the URL (sort, dir).
 */
export default function SortMenu({ view }: { view: ViewParams }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const sort = view.get('sort') ?? 'recommended'
  const option = SORT_OPTIONS.find((o) => o.key === sort) ?? SORT_OPTIONS[0]
  const dirParam = view.get('dir')
  // Ascending unless switched (picking a sort always starts ascending)
  const dir: SortDir = dirParam === 'desc' ? 'desc' : 'asc'
  const other: SortDir = dir === 'asc' ? 'desc' : 'asc'
  const DirIcon = dir === 'asc' ? ArrowUpNarrowWide : ArrowDownWideNarrow
  const Icon = ICON[option.key] ?? ArrowDownWideNarrow
  const hasOrder = option.key !== 'recommended' // best match only makes sense best-first

  // Close on a click outside or Escape
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const pick = (key: string) => {
    view.setMany({ sort: key === 'recommended' ? null : key, dir: key === 'recommended' ? null : 'asc' })
    setOpen(false)
  }

  return (
    <div ref={box} className="relative flex items-center gap-1.5">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Sort by: ${option.name}`}
        onClick={() => setOpen((v) => !v)}
        className={cx(
          'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors',
          open ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-bg hover:border-line-strong',
        )}
      >
        <Icon aria-hidden className="h-3.5 w-3.5 text-accent" />
        <span>{option.name}</span>
        <ChevronDown aria-hidden className={cx('h-3.5 w-3.5 text-muted transition-transform duration-200', open && 'rotate-180')} />
      </button>

      {hasOrder && (
        <Tooltip
          align="end"
          content={
            <>
              <strong>{option.label[dir]}</strong> at the top ({dir === 'asc' ? 'low to high' : 'high to low'}). Click for {option.label[other].toLowerCase()} first.
            </>
          }
        >
          <button
            type="button"
            onClick={() => view.set('dir', other)}
            aria-label={`Order: ${dir === 'asc' ? 'low to high' : 'high to low'}, ${option.label[dir]} first. Switch to ${option.label[other]} first`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-accent/60 bg-accent-soft px-2.5 font-mono text-[11px] font-bold text-accent shadow-[0_0_14px_-6px_var(--accent)] transition-colors hover:border-accent"
          >
            <DirIcon key={dir} aria-hidden className="h-3.5 w-3.5 animate-pop" strokeWidth={2.25} />
            {dir === 'asc' ? 'ASC' : 'DESC'}
          </button>
        </Tooltip>
      )}

      {open && (
        <div
          role="menu"
          aria-label="Sort by"
          className="absolute top-full right-0 z-30 mt-2 w-72 animate-fade-in overflow-hidden rounded-2xl border border-line-strong bg-surface p-1.5 shadow-2xl shadow-black/30"
        >
          {SORT_OPTIONS.map((o) => {
            const OIcon = ICON[o.key] ?? ArrowDownWideNarrow
            const on = o.key === option.key
            return (
              <button
                key={o.key}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                onClick={() => pick(o.key)}
                className={cx('group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors', on ? 'bg-accent-soft' : 'hover:bg-surface-2')}
              >
                <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-lg', on ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted group-hover:text-fg')}>
                  <OIcon aria-hidden className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cx('block text-sm font-semibold', on && 'text-accent')}>{o.name}</span>
                  <span className="block truncate text-[11px] text-muted">{o.hint}</span>
                </span>
                {on && <Check aria-hidden className="h-4 w-4 shrink-0 text-accent" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
