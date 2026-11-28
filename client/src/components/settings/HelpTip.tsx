import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { CircleHelp } from 'lucide-react'
import { cx } from '../../utils/cx'

/**
 * A small "?" that explains what a setting changes. Opens on click (and stays open until you click away or
 * press Escape), so it works on phones and with the keyboard too.
 */
export default function HelpTip({ label, children, align = 'start' }: { label: string; children: ReactNode; align?: 'start' | 'end' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <span ref={ref} className="relative inline-flex align-middle">
      <button
        type="button"
        aria-label={`What does ${label} do?`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          'grid h-6 w-6 place-items-center rounded-full border transition-all duration-200',
          open ? 'border-accent bg-accent text-accent-fg' : 'border-line-strong text-muted hover:-rotate-12 hover:border-accent hover:text-accent',
        )}
      >
        <CircleHelp aria-hidden className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          id={id}
          role="note"
          className={cx(
            'absolute top-full z-40 mt-2 w-72 max-w-[80vw] origin-top animate-pop rounded-xl border border-accent/40 bg-surface p-3.5 text-left text-sm leading-relaxed font-normal tracking-normal text-fg normal-case shadow-2xl shadow-black/25',
            align === 'start' ? 'left-0' : 'right-0',
          )}
        >
          <span className="mb-1 block font-mono text-[10px] tracking-[0.14em] text-accent uppercase">What this changes</span>
          {children}
        </span>
      )}
    </span>
  )
}
