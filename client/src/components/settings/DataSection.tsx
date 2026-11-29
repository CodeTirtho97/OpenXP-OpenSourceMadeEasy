import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Bookmark, Check, Download, FileCode2, FileJson, FileText, Trash2 } from 'lucide-react'
import { EXPORT_URL } from '../../api/account'
import { deletePreset, fetchPresets } from '../../api/feed'
import { usePlan } from '../../hooks/useMe'
import { buttonClass } from '../ui/buttonClass'
import Section, { type SectionMeta } from './Section'

const STORED = [
  'Your public GitHub profile: login and avatar',
  'XP, level, and the issues you saved or claimed',
  'Your pull requests, their scores and resume lines',
  'These settings and your saved filters',
  'Daily usage counts for plan limits',
]

/** Roughly how many saved filters fit before the list starts to scroll */
const SCROLL_HINT_AT = 6

/** A download as a big tappable card: icon, name, what's inside. */
function DownloadCard({ href, icon: Icon, title, note, locked }: { href: string; icon: typeof FileText; title: string; note: string; locked?: boolean }) {
  if (locked)
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line p-4 opacity-60">
        <Icon aria-hidden className="h-6 w-6 text-muted" />
        <span>
          <span className="block text-sm font-semibold">{title}</span>
          <span className="block text-xs text-muted">Included with Pro</span>
        </span>
      </div>
    )
  return (
    <a href={href} download className="group flex items-center gap-3 rounded-2xl border border-line p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent hover:bg-accent-soft">
      <Icon aria-hidden className="h-6 w-6 text-accent transition-transform duration-300 group-hover:-rotate-6" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold group-hover:text-accent">{title}</span>
        <span className="block text-xs text-muted">{note}</span>
      </span>
      <Download aria-hidden className="h-4 w-4 text-muted transition-transform group-hover:translate-y-0.5 group-hover:text-accent" />
    </a>
  )
}

/** What's stored, downloads (resume and everything), and saved filters. */
export default function DataSection({ meta, n }: { meta: SectionMeta; n: number }) {
  const queryClient = useQueryClient()
  const { data: plan } = usePlan()
  const presets = useQuery({ queryKey: ['presets'], queryFn: fetchPresets })
  const remove = useMutation({ mutationFn: deletePreset, onSuccess: (data) => queryClient.setQueryData(['presets'], data) })
  const formats = plan?.limits.resumeFormats ?? ['md']
  const list = presets.data?.presets ?? []

  return (
    <Section
      meta={meta}
      n={n}
      help={
        <>
          Everything OpenXP keeps about you is listed here, and you can download all of it. <strong>Resume lines</strong> are written from your merged pull requests (edit them in
          the Tracker). <strong>Saved filters</strong> are Explore searches you named, one click to rerun.
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <p className="mb-2 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">What's stored</p>
          <ul className="space-y-2 text-sm">
            {STORED.map((s) => (
              <li key={s} className="flex items-start gap-2">
                <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                {s}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Never: your GitHub token in any export, private repos, or anything posted for you. Details in the{' '}
            <Link to="/privacy" className="font-semibold text-accent hover:underline">
              Privacy policy
            </Link>
            .
          </p>
        </div>

        <div className="space-y-3">
          <p className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase">Downloads</p>
          <div className="grid gap-3">
            <DownloadCard href="/api/export/resume.md" icon={FileText} title="Resume (Markdown)" note="Lines from your merged PRs" />
            <DownloadCard href="/api/export/resume.tex" icon={FileCode2} title="Resume (LaTeX)" note="Ready for a CV template" locked={!formats.includes('tex')} />
          </div>
          <DownloadCard href={EXPORT_URL} icon={FileJson} title="Download all my data" note="One JSON file: profile, settings, claims, pull requests, usage" />
        </div>
      </div>

      <div className="mt-6">
        <p className="mb-2 flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
          <Bookmark aria-hidden className="h-3.5 w-3.5" /> Saved filters
          {presets.data && presets.data.limit !== null && presets.data.limit > 0 && (
            <span className="normal-case">
              | {list.length} of {presets.data.limit}
            </span>
          )}
        </p>
        {presets.isPending ? (
          <p className="font-mono text-sm text-muted">Loading…</p>
        ) : list.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line-strong p-4 text-sm text-muted">
            {presets.data?.limit === 0 ? 'Saving filters is a Pro feature.' : 'None yet. Save a search on Explore to rerun it in one click.'}{' '}
            <Link to="/explore" className="font-semibold text-accent hover:underline">
              Go to Explore
            </Link>
          </p>
        ) : (
          // Pro keeps up to 20 and Admin has no limit: the list scrolls in its own panel instead of stretching the page
          <div className="overflow-hidden rounded-2xl border border-line">
            <ul tabIndex={0} aria-label={`Saved filters: ${list.length}`} className="max-h-64 divide-y divide-line overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
              {list.map((p) => (
                <li key={p.name} className="group flex items-center gap-3 px-4 py-2.5 text-sm">
                  <Link to={`/explore?${p.query}`} className="flex-1 truncate font-semibold hover:text-accent">
                    {p.name}
                  </Link>
                  <button
                    type="button"
                    onClick={() => remove.mutate(p.name)}
                    disabled={remove.isPending}
                    aria-label={`Delete saved filter ${p.name}`}
                    className={buttonClass('ghost', 'sm', 'opacity-60 group-hover:opacity-100 hover:text-danger')}
                  >
                    <Trash2 aria-hidden className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
            {list.length > SCROLL_HINT_AT && (
              <p className="border-t border-line px-4 py-2 font-mono text-[11px] text-muted">
                {list.length} saved | scroll the list for more
              </p>
            )}
          </div>
        )}
      </div>
    </Section>
  )
}
