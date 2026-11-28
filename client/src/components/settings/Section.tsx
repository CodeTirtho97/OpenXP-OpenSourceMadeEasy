import type { ComponentType, ReactNode } from 'react'
import type { LucideProps } from 'lucide-react'
import { cx } from '../../utils/cx'
import HelpTip from './HelpTip'
import SectionIcon from './SectionIcon'

/** `tone`: the section's colour as a text class (e.g. text-level) */
export type SectionMeta = { id: string; title: string; short: string; icon: ComponentType<LucideProps>; tone: string }

/**
 * One settings section: icon tile, a numbered label, the title with its "?" explainer, the save marker on the
 * right, then the content. `danger` paints it red.
 */
export default function Section({
  meta,
  n,
  help,
  status,
  danger = false,
  children,
}: {
  meta: SectionMeta
  n: number
  help: ReactNode
  status?: ReactNode
  danger?: boolean
  children: ReactNode
}) {
  return (
    <section id={meta.id} aria-labelledby={`${meta.id}-title`} className={cx('group/sec scroll-mt-28 rounded-3xl border bg-surface p-6 shadow-sm shadow-black/5 sm:p-7', danger ? 'border-danger/40' : 'border-line')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <SectionIcon icon={meta.icon} tone={meta.tone} />
          <div className="pt-0.5">
            <p className={cx('font-mono text-[10px] tracking-[0.14em] uppercase', danger ? 'text-danger' : 'text-muted')}>
              {String(n).padStart(2, '0')} | {meta.short}
            </p>
            <h2 id={`${meta.id}-title`} className="flex items-center gap-2 text-xl font-bold tracking-tight">
              {meta.title}
              <HelpTip label={meta.title}>{help}</HelpTip>
            </h2>
          </div>
        </div>
        {status && <div className="pt-1">{status}</div>}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  )
}
