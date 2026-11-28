import { useState, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Compass,
  GraduationCap,
  Hammer,
  LayoutDashboard,
  MessageSquareText,
  Radar,
  Route,
  Search,
  SquareKanban,
  Target,
  Trophy,
  type LucideProps,
} from 'lucide-react'
import { fetchResources } from '../api/resources'
import { buttonClass } from '../components/ui/buttonClass'
import GitHubMark from '../components/ui/GitHubMark'
import Reveal from '../components/ui/Reveal'
import ResourceCard from '../components/wiki/ResourceCard'
import SiteLogo from '../components/wiki/SiteLogo'
import WriteItRight from '../components/wiki/WriteItRight'
import { useMe } from '../hooks/useMe'
import { useScrollSpy } from '../hooks/useScrollSpy'
import type { LearningResource } from '../types/resources'
import { cx } from '../utils/cx'

type Chapter = { id: string; icon: ComponentType<LucideProps>; title: string; short: string; tags: string[] }

// The chapters, in reading order. Tags pick the resources each one shows.
const CHAPTERS: Chapter[] = [
  { id: 'understand', icon: Compass, title: 'Understand open source', short: 'How projects work and accept your help', tags: ['start-here'] },
  { id: 'toolkit', icon: Hammer, title: 'Build your toolkit', short: 'Git, GitHub and the command line', tags: ['git', 'github', 'cli'] },
  { id: 'practise', icon: Target, title: 'Practise and find issues', short: 'A safe first PR, then a real one', tags: ['practice', 'find-issues'] },
  { id: 'communicate', icon: MessageSquareText, title: 'Communicate', short: 'Write messages maintainers answer', tags: ['communication'] },
]

const TOOLKIT_FILTERS = [
  { tag: 'all', label: 'All' },
  { tag: 'git', label: 'Git' },
  { tag: 'github', label: 'GitHub' },
  { tag: 'cli', label: 'Command line' },
]

const SIGNED_IN_PERKS: { icon: ComponentType<LucideProps>; title: string; text: string }[] = [
  { icon: Route, title: 'Your starter path', text: 'Practice repos and easy issues picked for your languages.' },
  { icon: BookOpen, title: 'Docs for every issue', text: 'The repo’s contributing guide and docs, one click from each issue.' },
  { icon: SquareKanban, title: 'A Tracker', text: 'Follow your claims and pull requests from first comment to merge.' },
  { icon: Radar, title: 'The GSoC meter', text: 'See how close you are to a strong Google Summer of Code profile.' },
]

const Grid = ({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 }) => <div className={cx('grid gap-4 sm:grid-cols-2', cols === 3 && 'xl:grid-cols-3')}>{children}</div>

const Label = ({ children }: { children: ReactNode }) => <p className="mb-3 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">{children}</p>

/** A chapter: icon, number, title and a line of context, then its content. */
function ChapterSection({ n, c, lead, children }: { n: number; c: Chapter; lead: ReactNode; children: ReactNode }) {
  return (
    <Reveal as="section" className="scroll-mt-28">
      <div id={c.id} aria-labelledby={`${c.id}-title`}>
        <div className="mb-6 flex items-start gap-4">
          <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent">
            <c.icon className="h-6 w-6" />
          </span>
          <div>
            <p className="font-mono text-[11px] tracking-[0.14em] text-accent uppercase">Chapter {n}</p>
            <h2 id={`${c.id}-title`} className="text-2xl font-bold tracking-tight">
              {c.title}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">{lead}</p>
          </div>
        </div>
        {children}
      </div>
    </Reveal>
  )
}

/** Git, GitHub and the command line, with chips to narrow it down. Interactive ones first. */
function Toolkit({ items }: { items: LearningResource[] }) {
  const [tag, setTag] = useState('all')
  const shown = items.filter((r) => tag === 'all' || r.tag === tag).sort((a, b) => Number(b.kind === 'interactive') - Number(a.kind === 'interactive'))
  return (
    <>
      <div role="group" aria-label="Filter the toolkit" className="mb-5 flex flex-wrap gap-2">
        {TOOLKIT_FILTERS.map((f) => {
          const count = f.tag === 'all' ? items.length : items.filter((r) => r.tag === f.tag).length
          if (!count) return null
          const on = tag === f.tag
          return (
            <button
              key={f.tag}
              type="button"
              aria-pressed={on}
              onClick={() => setTag(f.tag)}
              className={cx('inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors', on ? 'border-accent bg-accent text-accent-fg' : 'border-line text-muted hover:border-line-strong hover:text-fg')}
            >
              {f.label}
              <span className={cx('rounded-full px-1.5 font-mono text-[10px]', on ? 'bg-accent-fg/20' : 'bg-surface-2')}>{count}</span>
            </button>
          )
        })}
      </div>
      <Grid>
        {shown.map((r, i) => (
          <div key={r.url} className="animate-fade-up" style={{ animationDelay: `${i * 40}ms` } as CSSProperties}>
            <ResourceCard r={r} />
          </div>
        ))}
      </Grid>
    </>
  )
}

/** The Wiki (plan §12): four short chapters from zero to a first merged PR, plus programs. Public; signing in adds the personal parts. */
export default function Wiki() {
  const { me } = useMe()
  const { data, isPending, error } = useQuery({ queryKey: ['resources'], queryFn: fetchResources, staleTime: Infinity })
  const active = useScrollSpy(CHAPTERS.map((c) => c.id))
  const by = (...tags: string[]) => (data?.learning ?? []).filter((r) => tags.includes(r.tag))
  const [understand, toolkit, practise, communicate] = CHAPTERS

  return (
    <div className="space-y-20">
      {/* Hero: the headline, and a contents panel to jump in */}
      <header className="relative overflow-hidden rounded-3xl border border-line bg-surface px-6 py-10 sm:px-10">
        <div aria-hidden className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle at 90% 10%, var(--accent-soft), transparent 45%), radial-gradient(circle at 0% 100%, var(--level-soft), transparent 40%)' }} />
        <div className="relative grid items-center gap-10 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
              <GraduationCap aria-hidden className="h-4 w-4 text-accent" /> // wiki
            </p>
            <h1 className="mt-3 text-4xl leading-tight font-bold tracking-tight sm:text-5xl">
              Everything you need to know to become a <span className="text-accent">master at open-source contribution</span>.
            </h1>
            <p className="mt-4 max-w-xl text-lg text-muted">The best free guides, picked and kept short. Just enough to make your first pull request, and to keep going after it.</p>
          </div>

          <nav aria-label="Contents" className="rounded-2xl border border-line bg-bg/60 p-2 backdrop-blur">
            <p className="px-3 pt-2 pb-1 font-mono text-[10px] tracking-[0.14em] text-muted uppercase">Contents</p>
            <ol>
              {CHAPTERS.map((c, i) => {
                const on = active === c.id
                const reads = by(...c.tags).length
                return (
                  <li key={c.id} className="animate-fade-up" style={{ animationDelay: `${i * 80}ms` } as CSSProperties}>
                    <a
                      href={`#${c.id}`}
                      aria-current={on ? 'location' : undefined}
                      className={cx('group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors', on ? 'bg-accent-soft' : 'hover:bg-surface-2')}
                    >
                      <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-colors', on ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted group-hover:text-accent')}>
                        <c.icon aria-hidden className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{c.title}</span>
                        <span className="block truncate text-xs text-muted">{c.short}</span>
                      </span>
                      {data && reads > 0 && <span className="shrink-0 font-mono text-[10px] text-muted">{reads} reads</span>}
                      <ArrowRight aria-hidden className="h-4 w-4 shrink-0 -translate-x-1 text-accent opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                    </a>
                  </li>
                )
              })}
            </ol>
          </nav>
        </div>
      </header>

      {isPending && <p className="font-mono text-sm text-muted">Loading the Wiki…</p>}
      {error && (
        <p role="alert" className="text-danger">
          Couldn't load the Wiki.
        </p>
      )}

      {data && (
        <>
          <ChapterSection n={1} c={understand} lead="What open source is, how a project decides what to accept, and the few rules every contributor should know.">
            <Grid>
              {by('start-here').map((r) => (
                <ResourceCard key={r.url} r={r} />
              ))}
            </Grid>
          </ChapterSection>

          <ChapterSection n={2} c={toolkit} lead="Git saves your changes, GitHub is where you share them, and the command line is where you run both. Start with the interactive ones.">
            <Toolkit items={by(...toolkit.tags)} />
          </ChapterSection>

          <ChapterSection n={3} c={practise} lead="Make a first pull request somewhere built for beginners, then pick a real issue.">
            <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
              {by('practice').map((r) => (
                <ResourceCard key={r.url} r={r} featured />
              ))}
              {/* OpenXP's own finder */}
              <Link
                to={me ? '/explore' : '/login'}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-accent/40 bg-accent-soft p-5 transition-[transform,border-color] duration-200 hover:-translate-y-1 hover:border-accent"
              >
                <span aria-hidden className="grid h-14 w-14 place-items-center rounded-2xl bg-accent text-accent-fg transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
                  <Search className="h-7 w-7" />
                </span>
                <span className="mt-4 text-lg font-semibold">Let OpenXP find one</span>
                <span className="mt-1.5 text-sm text-muted">Issues matched to your languages and level, with the XP each one is worth.</span>
                <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-accent">
                  {me ? 'Open Explore' : 'Sign in to explore'} <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            </div>
            {by('find-issues').length > 0 && (
              <div className="mt-8">
                <Label>Or browse beginner issues</Label>
                <Grid cols={2}>
                  {by('find-issues').map((r) => (
                    <ResourceCard key={r.url} r={r} />
                  ))}
                </Grid>
              </div>
            )}
          </ChapterSection>

          <ChapterSection n={4} c={communicate} lead="Most of contributing is talking. Here are the three messages you’ll write most, and what makes them work. OpenXP never posts for you.">
            <WriteItRight templates={data.templates} />
            {by('communication').length > 0 && (
              <div className="mt-8">
                <Label>Read more</Label>
                <Grid cols={2}>
                  {by('communication').map((r) => (
                    <ResourceCard key={r.url} r={r} />
                  ))}
                </Grid>
              </div>
            )}
          </ChapterSection>

          {/* Programs */}
          <Reveal as="section" className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
            <div aria-labelledby="programs-title">
              <p className="flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
                <Trophy aria-hidden className="h-4 w-4 text-xp" /> // what's next
              </p>
              <h2 id="programs-title" className="mt-1 text-2xl font-bold tracking-tight">
                Programs to aim for
              </h2>
              <p className="mt-1 text-sm text-muted">Mentored programs, some of them paid. Dates change every year, so always check the official site.</p>
              <ul className="mt-6 grid gap-4 md:grid-cols-3">
                {data.programs.map((p) => (
                  <li key={p.name}>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group flex h-full flex-col rounded-2xl border border-line bg-bg/40 p-5 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-xp/60 hover:shadow-xl hover:shadow-black/20"
                    >
                      <span className="flex items-start justify-between gap-3">
                        <SiteLogo url={p.url} fallback={Trophy} size="lg" />
                        <ArrowUpRight aria-hidden className="h-4 w-4 text-muted transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-xp" />
                      </span>
                      <span className="mt-4 font-semibold leading-snug transition-colors group-hover:text-xp">{p.name}</span>
                      <span className="mt-3 space-y-1 text-xs text-muted">
                        <span className="block">
                          <span className="font-semibold text-fg">Who:</span> {p.who}
                        </span>
                        <span className="block">
                          <span className="font-semibold text-fg">When:</span> {p.window}
                        </span>
                      </span>
                      <span className="mt-3 text-sm text-muted">{p.notes}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          {/* Go further */}
          <Reveal as="section" className="overflow-hidden rounded-3xl border border-accent/40 bg-accent-soft p-6 sm:p-8">
            <div aria-labelledby="further-title" className="grid items-center gap-8 lg:grid-cols-[1fr_1.4fr]">
              <div>
                <h2 id="further-title" className="text-2xl font-bold tracking-tight">
                  {me ? 'Put it into practice' : 'Sign in to go further'}
                </h2>
                <p className="mt-2 text-muted">{me ? 'Your starter path and matching issues are waiting on your dashboard.' : 'Everything here is free to read. Signing in makes it personal.'}</p>
                {me ? (
                  <Link to="/dashboard" className={buttonClass('primary', 'lg', 'mt-6')}>
                    <LayoutDashboard aria-hidden className="h-4 w-4" /> Go to your dashboard
                  </Link>
                ) : (
                  <Link to="/login" className={buttonClass('primary', 'lg', 'mt-6')}>
                    <GitHubMark className="h-4 w-4" /> Start with GitHub
                  </Link>
                )}
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {SIGNED_IN_PERKS.map((p) => (
                  <li key={p.title} className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
                    <p.icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                    <span>
                      <span className="block font-semibold">{p.title}</span>
                      <span className="block text-sm text-muted">{p.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          <p className="text-center text-sm text-muted">
            Wondering how XP works?{' '}
            <Link to="/how-it-works" className="group inline-flex items-center gap-1 font-semibold text-accent">
              See the scoring <ArrowRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </p>
        </>
      )}
    </div>
  )
}
