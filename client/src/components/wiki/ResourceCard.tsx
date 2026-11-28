import type { ComponentType } from 'react'
import { ArrowUpRight, BookOpen, BookText, FileText, GitPullRequest, GraduationCap, MousePointerClick, Wrench, type LucideProps } from 'lucide-react'
import type { LearningResource, ResourceKind } from '../../types/resources'
import { cx } from '../../utils/cx'
import { domainOf } from './logos'
import SiteLogo from './SiteLogo'

const KIND: Record<ResourceKind, { icon: ComponentType<LucideProps>; label: string; chip: string; hover: string }> = {
  guide: { icon: BookOpen, label: 'Guide', chip: 'bg-level-soft text-level', hover: 'hover:border-level/60' },
  interactive: { icon: MousePointerClick, label: 'Interactive', chip: 'bg-accent-soft text-accent', hover: 'hover:border-accent/60' },
  course: { icon: GraduationCap, label: 'Course', chip: 'bg-accent-soft text-accent', hover: 'hover:border-accent/60' },
  book: { icon: BookText, label: 'Book', chip: 'bg-xp-soft text-xp', hover: 'hover:border-xp/60' },
  docs: { icon: FileText, label: 'Docs', chip: 'bg-surface-2 text-muted', hover: 'hover:border-line-strong' },
  tool: { icon: Wrench, label: 'Tool', chip: 'bg-warn-soft text-warn', hover: 'hover:border-warn/60' },
  practice: { icon: GitPullRequest, label: 'Practice', chip: 'bg-success-soft text-success', hover: 'hover:border-success/60' },
}

/** A resource: the site's own icon, what kind of thing it is, what you get from it. The whole card links out. */
export default function ResourceCard({ r, featured = false }: { r: LearningResource; featured?: boolean }) {
  const k = KIND[r.kind ?? 'guide']
  return (
    <a
      href={r.url}
      target="_blank"
      rel="noreferrer"
      className={cx(
        'group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-surface p-5 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/20',
        featured ? 'border-success/50 hover:border-success' : cx('border-line', k.hover),
      )}
    >
      {/* Soft glow that appears on hover */}
      <span aria-hidden className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-accent/10 opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100" />
      <span className="relative flex items-start justify-between gap-3">
        <SiteLogo url={r.url} fallback={k.icon} size={featured ? 'lg' : 'md'} />
        <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', k.chip)}>
          <k.icon aria-hidden className="h-3 w-3" />
          {k.label}
        </span>
      </span>
      <span className={cx('relative mt-4 font-semibold leading-snug transition-colors group-hover:text-accent', featured ? 'text-lg' : 'text-base')}>{r.title}</span>
      {r.blurb && <span className="relative mt-1.5 text-sm leading-relaxed text-muted">{r.blurb}</span>}
      <span className="relative mt-auto flex items-center justify-between gap-2 pt-4">
        <span className="truncate font-mono text-[11px] text-muted/70">{domainOf(r.url)}</span>
        <span className="inline-flex shrink-0 translate-x-1 items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100">
          Open <ArrowUpRight aria-hidden className="h-3 w-3" />
        </span>
      </span>
    </a>
  )
}
