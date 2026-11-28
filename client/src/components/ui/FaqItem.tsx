import { useId, useState, type ComponentType, type ReactNode } from 'react'
import { ChevronDown, type LucideProps } from 'lucide-react'
import { cx } from '../../utils/cx'

/**
 * One question. The answer slides open and closed smoothly: its row animates from 0fr to 1fr (a height
 * transition that works for any content), while the text fades and the chevron turns.
 */
export default function FaqItem({ icon: Icon, q, a }: { icon: ComponentType<LucideProps>; q: string; a: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={cx('rounded-2xl border bg-surface transition-colors duration-300', open ? 'border-accent/50' : 'border-line hover:border-line-strong')}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-4 p-4 text-left font-semibold">
        <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors duration-300', open ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-muted')}>
          <Icon aria-hidden className="h-4 w-4" />
        </span>
        <span className="flex-1">{q}</span>
        <ChevronDown aria-hidden className={cx('h-4 w-4 shrink-0 text-muted transition-transform duration-300 ease-out', open && 'rotate-180')} />
      </button>
      <div id={id} role="region" aria-label={q} className={cx('grid transition-[grid-template-rows] duration-300 ease-out', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
        <div className="overflow-hidden">
          <div className={cx('px-4 pb-4 pl-17 text-sm text-muted transition-[opacity,transform] duration-300 ease-out', open ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0')} inert={!open}>
            {a}
          </div>
        </div>
      </div>
    </div>
  )
}
