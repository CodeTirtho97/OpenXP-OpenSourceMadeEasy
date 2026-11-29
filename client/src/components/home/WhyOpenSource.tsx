import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, ArrowUpRight, Briefcase, GraduationCap, Quote, Users, Wrench } from 'lucide-react'
import Reveal from '../ui/Reveal'
import { cx } from '../../utils/cx'
import { prefersMotion } from '../../utils/motion'

// Well-known, attributable lines from the open-source canon
const QUOTES = [
  { text: 'Talk is cheap. Show me the code.', who: 'Linus Torvalds', role: 'Creator of Linux and Git' },
  { text: 'Given enough eyeballs, all bugs are shallow.', who: 'Eric S. Raymond', role: 'The Cathedral and the Bazaar' },
  { text: "Every good work of software starts by scratching a developer's personal itch.", who: 'Eric S. Raymond', role: 'The Cathedral and the Bazaar' },
  { text: 'Free software is a matter of liberty, not price.', who: 'The Free Software Definition', role: 'GNU Project' },
]

const REASONS = [
  { icon: Wrench, title: 'Work on real code', text: 'Production codebases, real users and real constraints, not toy projects.' },
  { icon: Users, title: 'Get reviewed by maintainers', text: 'Code review from experienced engineers is the fastest way to improve.' },
  { icon: Briefcase, title: 'Build a public track record', text: 'Merged PRs are proof of work that anyone can click and read.' },
  { icon: GraduationCap, title: 'Open doors', text: 'Programs like Google Summer of Code start with your first contributions.' },
]

const READS = [
  { title: 'How to Contribute to Open Source', source: 'opensource.guide', url: 'https://opensource.guide/how-to-contribute/' },
  { title: 'First Contributions: make your first PR', source: 'github.com', url: 'https://github.com/firstcontributions/first-contributions' },
  { title: 'Learn Git Branching (interactive)', source: 'learngitbranching.js.org', url: 'https://learngitbranching.js.org/' },
  { title: 'Google Summer of Code', source: 'summerofcode.withgoogle.com', url: 'https://summerofcode.withgoogle.com/' },
]

function QuoteRotator() {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!prefersMotion()) return
    const id = setTimeout(() => setI((x) => (x + 1) % QUOTES.length), 6500)
    return () => clearTimeout(id)
  }, [i])
  const q = QUOTES[i]
  return (
    <figure className="relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface p-8">
      <Quote aria-hidden className="absolute -top-2 -right-2 h-32 w-32 rotate-12 text-accent/10" />
      <div key={i} className="relative animate-fade-up">
        <blockquote className="text-2xl leading-snug font-bold sm:text-3xl">“{q.text}”</blockquote>
        <figcaption className="mt-5 font-mono text-sm">
          <span className="text-accent">{q.who}</span>
          <span className="text-muted"> | {q.role}</span>
        </figcaption>
      </div>
      <div className="relative mt-8 flex gap-1.5">
        {QUOTES.map((_, n) => (
          <button
            key={n}
            type="button"
            aria-label={`Show quote ${n + 1}`}
            aria-current={n === i}
            onClick={() => setI(n)}
            className={cx('h-1.5 rounded-full transition-all', n === i ? 'w-8 bg-accent' : 'w-3 bg-line-strong hover:bg-muted')}
          />
        ))}
      </div>
    </figure>
  )
}

/** Landing page: why contributing to open source is worth it. */
export default function WhyOpenSource() {
  return (
    <section aria-labelledby="why-title">
      <Reveal className="mx-auto max-w-2xl text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// why bother?</p>
        <h2 id="why-title" className="mt-2 text-4xl font-bold tracking-tight">
          Why <span className="text-accent">open source</span>?
        </h2>
      </Reveal>

      <div className="mt-12 grid gap-8 lg:grid-cols-2">
        <Reveal>
          <QuoteRotator />
        </Reveal>
        <Reveal delay={100}>
          <ul className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
            {REASONS.map((r) => (
              <li key={r.title} className="group">
                <span className="grid h-10 w-10 place-items-center rounded-lg border border-line text-level transition-all group-hover:-rotate-6 group-hover:border-level group-hover:bg-level-soft">
                  <r.icon aria-hidden className="h-5 w-5" />
                </span>
                <h3 className="mt-3 font-bold">{r.title}</h3>
                <p className="mt-1 text-sm text-muted">{r.text}</p>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>

      <Reveal delay={150} className="mt-14">
        <div className="flex items-end justify-between gap-4 border-b border-line pb-3">
          <h3 className="font-mono text-xs uppercase tracking-[0.14em] text-muted">Start-here reads</h3>
          <Link to="/wiki" className="group inline-flex items-center gap-1 text-sm font-semibold text-accent">
            More in the Wiki
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
        <ul className="divide-y divide-line">
          {READS.map((r, n) => (
            <li key={r.url}>
              <a href={r.url} target="_blank" rel="noreferrer" className="group flex items-center gap-4 py-4 transition-colors hover:text-accent">
                <span className="font-mono text-xs text-muted">0{n + 1}</span>
                <span className="flex-1 font-semibold">{r.title}</span>
                <span className="hidden font-mono text-xs text-muted sm:inline">{r.source}</span>
                <ArrowUpRight aria-hidden className="h-4 w-4 text-muted transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent" />
              </a>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  )
}
