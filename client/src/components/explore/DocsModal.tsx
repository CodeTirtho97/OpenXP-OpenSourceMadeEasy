import { useEffect, useRef, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowUpRight, BookOpen, Compass, FileText, GitBranch, Hammer, Lightbulb, MessageSquareText, Target, Wrench, X, type LucideProps } from 'lucide-react'
import { fetchRepoDocs, fetchResources } from '../../api/resources'
import type { FeedIssue } from '../../types/feed'
import type { DocsLink } from '../../types/resources'
import { cx } from '../../utils/cx'
import { TECH_STACK } from '../../utils/stack'
import { buttonClass } from '../ui/buttonClass'
import GitHubMark from '../ui/GitHubMark'
import TechLogo from '../settings/TechLogo'
import { hasLogo } from '../settings/techLogos'
import SiteLogo from '../wiki/SiteLogo'

// The Wiki's chapters (pages/Wiki.tsx), for players new to contributing
const WIKI: { id: string; title: string; short: string; icon: ComponentType<LucideProps> }[] = [
  { id: 'understand', title: 'Understand open source', short: 'How projects accept your help', icon: Compass },
  { id: 'toolkit', title: 'Build your toolkit', short: 'Git, GitHub and the command line', icon: Hammer },
  { id: 'practise', title: 'Practise and find issues', short: 'A safe first PR, then a real one', icon: Target },
  { id: 'communicate', title: 'Communicate', short: 'Write messages maintainers answer', icon: MessageSquareText },
]
const TOOL_NAMES = new Set(TECH_STACK.map((t) => t.name.toLowerCase()))

/** A reference link. `tile` is the small square on the left (an icon or a logo); `tag` is a short accent label. */
type Ref = { title: string; url: string; note?: string; tile: ReactNode; tag?: string; internal?: boolean }

/** A lucide icon in the standard tile. */
const IconTile = ({ icon: Icon }: { icon: ComponentType<LucideProps> }) => (
  <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted transition-colors duration-200 group-hover:bg-accent-soft group-hover:text-accent">
    <Icon className="h-4 w-4" />
  </span>
)

/** A technology's logo in the standard tile (a book icon when there's no logo). */
const LogoTile = ({ name }: { name: string }) =>
  hasLogo(name) ? (
    <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2">
      <TechLogo name={name} className="h-4 w-4" />
    </span>
  ) : (
    <IconTile icon={BookOpen} />
  )

/** One column: a mono heading with a count, then its links. Fades in after the ones before it. */
function Column({ title, refs, empty, i }: { title: string; refs: Ref[]; empty: string; i: number }) {
  return (
    <section className="min-w-0 animate-fade-up" style={{ animationDelay: `${80 + i * 70}ms` } as CSSProperties} aria-label={title}>
      <h3 className="mb-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
        {title}
        {refs.length > 0 && <span className="rounded-full bg-surface-2 px-1.5 text-[10px] tracking-normal">{refs.length}</span>}
      </h3>
      {refs.length === 0 ? (
        <p className="text-xs text-muted">{empty}</p>
      ) : (
        <ul className="space-y-1.5">
          {refs.map((r) => {
            const inner = (
              <>
                <span className="transition-transform duration-200 group-hover:-rotate-3 group-hover:scale-105">{r.tile}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium transition-colors group-hover:text-accent">{r.title}</span>
                    {r.tag && <span className="shrink-0 font-mono text-[9px] font-bold uppercase tracking-wider text-accent">{r.tag}</span>}
                  </span>
                  {r.note && <span className="block truncate text-[11px] text-muted">{r.note}</span>}
                </span>
                <ArrowUpRight
                  aria-hidden
                  className={cx(
                    'h-3.5 w-3.5 shrink-0 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent group-hover:opacity-100',
                    r.internal && 'rotate-45',
                  )}
                />
              </>
            )
            const cls =
              'group flex items-center gap-2.5 rounded-xl border border-transparent px-2 py-1.5 transition-all duration-200 hover:-translate-y-px hover:border-line hover:bg-surface-2/60 focus-visible:border-accent focus-visible:outline-none'
            return (
              <li key={r.url}>
                {r.internal ? (
                  <Link to={r.url} className={cls}>
                    {inner}
                  </Link>
                ) : (
                  <a href={r.url} target="_blank" rel="noreferrer" className={cls}>
                    {inner}
                  </a>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** "TypeScript docs" → "TypeScript". */
const subject = (title: string) => title.replace(/\s+(docs|documentation|guide)$/i, '').trim()

/**
 * Docs for one issue, in four columns: this repo's own guides, docs for its language and tools, Git and GitHub basics,
 * and the OpenXP Wiki for first-time contributors. A short next step and the issue link sit at the bottom.
 * A centred window, rendered on <body> (the card is clipped to its shape); closes with ✕, Escape or a click outside.
 */
export default function DocsModal({ issue, onClose }: { issue: FeedIssue; onClose: () => void }) {
  const docs = useQuery({ queryKey: ['repo-docs', issue.repoId], queryFn: () => fetchRepoDocs(issue.repoId!), enabled: Boolean(issue.repoId), staleTime: 10 * 60_000 })
  const resources = useQuery({ queryKey: ['resources'], queryFn: fetchResources, staleTime: Infinity })
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [onClose])

  // The contributing guide we already know about shows at once (and stays if the full list can't be loaded)
  const known: DocsLink[] = issue.repo.contributingUrl ? [{ kind: 'contributing', title: 'Contributing guide', url: issue.repo.contributingUrl }] : []
  const links = docs.data?.links ?? known
  // No link twice anywhere in the window: the same page (ignoring http/https, www, a trailing slash, #section or
  // ?query) shows once, and within a column the same title shows once
  const seen = new Set<string>()
  const pageOf = (url: string) =>
    url
      .toLowerCase()
      .replace(/^https?:\/\/(www\.)?/, '')
      .replace(/[#?].*$/, '')
      .replace(/\/+$/, '')
  const once = (r: Ref) => {
    const key = pageOf(r.url)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }
  const distinctTitles = (refs: Ref[]) => refs.filter((r, i) => refs.findIndex((x) => x.title.toLowerCase() === r.title.toLowerCase()) === i)

  const repoRefs: Ref[] = links
    .filter((l) => l.kind === 'contributing' || l.kind === 'readme' || l.kind === 'docsFolder')
    .sort((a, b) => Number(b.kind === 'contributing') - Number(a.kind === 'contributing'))
    .map((l): Ref => ({
      title: l.title,
      url: l.url,
      note: l.kind === 'contributing' ? 'How this repo takes contributions' : 'What the project is and how to run it',
      tag: l.kind === 'contributing' ? 'Start here' : undefined,
      tile: <IconTile icon={l.kind === 'contributing' ? FileText : BookOpen} />,
    }))
    .filter(once)
    .filter((r, _i, all) => distinctTitles(all).includes(r))
  const stackRefs: Ref[] = links
    // Languages, and real frameworks and tools (not GitHub Actions, which nearly every repo has)
    .filter((l) => l.kind === 'language' || (l.kind === 'tech' && TOOL_NAMES.has(subject(l.title).toLowerCase())))
    .flatMap((l): Ref[] => [
      { title: l.title, url: l.url, note: l.kind === 'language' ? 'Language reference' : 'Framework or tool', tile: <LogoTile name={subject(l.title)} /> },
      ...(l.extra ?? []).map((e): Ref => ({ title: e.title, url: e.url, note: `For ${subject(l.title)}`, tile: <IconTile icon={l.kind === 'tech' ? Wrench : BookOpen} /> })),
    ])
    .filter(once)
    .filter((r, _i, all) => distinctTitles(all).includes(r))
    .slice(0, 6)
  const gitRefs: Ref[] = (resources.data?.learning ?? [])
    .filter((r) => r.tag === 'git' || r.tag === 'github')
    .sort((a, b) => Number(b.kind === 'interactive') - Number(a.kind === 'interactive'))
    .map((r): Ref => ({ title: r.title, url: r.url, note: r.blurb, tile: <SiteLogo url={r.url} fallback={GitBranch} size="sm" /> }))
    .filter(once)
    .filter((r, _i, all) => distinctTitles(all).includes(r))
    .slice(0, 5)
  const wikiRefs: Ref[] = WIKI.map((w) => ({ title: w.title, url: `/wiki#${w.id}`, note: w.short, internal: true, tile: <IconTile icon={w.icon} /> }))

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6">
      <div className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="docs-title"
        tabIndex={-1}
        className="relative flex max-h-[88vh] w-full max-w-6xl animate-modal-in flex-col overflow-hidden rounded-3xl border border-line-strong bg-surface shadow-2xl shadow-black/40 outline-none"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
              <BookOpen className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id="docs-title" className="text-lg font-bold tracking-tight">
                Everything to read for this mission
              </h2>
              <p className="truncate font-mono text-xs text-muted">
                {issue.repo.fullName} | #{issue.number}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg">
            <X aria-hidden className="h-5 w-5 transition-transform duration-200 hover:rotate-90" />
          </button>
        </div>

        <div className="grid gap-x-5 gap-y-8 overflow-y-auto px-5 py-6 md:grid-cols-2 xl:grid-cols-4 xl:divide-x xl:divide-line [&>*]:xl:pl-5 [&>*:first-child]:xl:pl-0">
          <Column i={0} title="This repo" refs={repoRefs} empty={docs.isPending && issue.repoId ? 'Finding the repo’s guides…' : 'No guides found. The README is the place to start.'} />
          <Column i={1} title="Language and tools" refs={stackRefs} empty={docs.isPending && issue.repoId ? 'Loading…' : 'No docs for this stack yet.'} />
          <Column i={2} title="Git and GitHub" refs={gitRefs} empty={resources.isPending ? 'Loading…' : 'See the Wiki’s toolkit chapter.'} />
          <Column i={3} title="Learn on OpenXP" refs={wikiRefs} empty="" />
        </div>

        {/* What to do next */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2/40 px-6 py-3.5">
          <p className="inline-flex items-center gap-2 text-xs text-muted">
            <Lightbulb aria-hidden className="h-4 w-4 shrink-0 text-xp" />
            <span>
              <strong className="text-fg">Next:</strong> read the contributing guide, then comment on the issue to ask for it.
            </span>
          </p>
          <a href={issue.url} target="_blank" rel="noreferrer" className={buttonClass('primary', 'sm', 'group')}>
            <GitHubMark className="h-3.5 w-3.5" />
            Open the issue on GitHub
            <ArrowUpRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </a>
        </div>
      </div>
    </div>,
    document.body,
  )
}
