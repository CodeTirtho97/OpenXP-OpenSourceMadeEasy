import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cx } from '../../utils/cx'

/** Page numbers to show: always the first and last, the current one and its neighbours, with gaps as null. */
function pageList(page: number, pages: number): (number | null)[] {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages))
  const sorted = [...keep].sort((a, b) => a - b)
  const out: (number | null)[] = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(p - sorted[i - 1] === 2 ? p - 1 : null)
    out.push(p)
  })
  return out
}

const btn = 'grid h-9 min-w-9 place-items-center rounded-lg border px-2 font-mono text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-35'

/** "Showing 31–60 of 100 issues" and the page buttons. */
export default function Pagination({ page, size, total, onPage }: { page: number; size: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size))
  const first = total === 0 ? 0 : (page - 1) * size + 1
  const last = Math.min(total, page * size)
  return (
    <div className="flex flex-col items-center gap-3 border-t border-dashed border-line pt-5 sm:flex-row sm:justify-between">
      <p className="text-sm text-muted" data-testid="showing">
        Showing <strong className="font-mono text-fg">{first === last ? first : `${first}–${last}`}</strong> of <strong className="font-mono text-fg">{total.toLocaleString()}</strong> issue{total === 1 ? '' : 's'}
      </p>
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center gap-1.5">
          <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className={cx(btn, 'border-line hover:border-line-strong')}>
            <ChevronLeft aria-hidden className="h-4 w-4" />
          </button>
          {pageList(page, pages).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} aria-hidden className="px-1 text-muted">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                aria-label={`Page ${p}`}
                aria-current={p === page ? 'page' : undefined}
                onClick={() => onPage(p)}
                className={cx(btn, p === page ? 'border-accent bg-accent font-bold text-accent-fg' : 'border-line hover:border-line-strong hover:text-fg')}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className={cx(btn, 'border-line hover:border-line-strong')}>
            <ChevronRight aria-hidden className="h-4 w-4" />
          </button>
        </nav>
      )}
    </div>
  )
}
