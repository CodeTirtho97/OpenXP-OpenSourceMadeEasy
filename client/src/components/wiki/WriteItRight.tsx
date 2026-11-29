import { useState, type ComponentType } from 'react'
import { Check, Clock, GitPullRequest, MessageCircleQuestion, X, type LucideProps } from 'lucide-react'
import type { Template } from '../../types/resources'
import { cx } from '../../utils/cx'
import CopyButton from '../ui/CopyButton'

/** Parts of an example message: plain text, a bold label, or a numbered part that a tip explains. */
type Part = string | { b: string } | { n: number; text: string }
type Moment = {
  id: string
  tab: string
  icon: ComponentType<LucideProps>
  where: string
  bad: { text: string; why: string }
  good: Part[]
  tips: { title: string; text: string }[]
  template: string // id in templates.json
}

const MOMENTS: Moment[] = [
  {
    id: 'ask',
    tab: 'Asking to work on an issue',
    icon: MessageCircleQuestion,
    where: 'A comment on the issue, before you start',
    bad: { text: 'Can I work on this?', why: 'No plan and nothing to answer, so the maintainer has to ask you follow-up questions first.' },
    good: [
      "Hi! I'd like to work on this. ",
      { n: 1, text: 'I think the bug is in `parseDate()`: it fails when a date has no timezone.' },
      ' ',
      { n: 2, text: 'My plan is to fall back to UTC and add a test for it.' },
      ' ',
      { n: 3, text: 'Does that sound right, and is anyone else already on it?' },
    ],
    tips: [
      { title: 'Show you looked', text: 'Point to where the problem is. It proves you read the issue and the code.' },
      { title: 'Say your plan', text: 'One or two sentences. The maintainer can correct you before you write any code.' },
      { title: 'Ask, don’t assume', text: 'Check the approach and whether someone else is on it, then wait for a reply.' },
    ],
    template: 'ask-to-work',
  },
  {
    id: 'pr',
    tab: 'Your PR description',
    icon: GitPullRequest,
    where: 'The description of your pull request',
    bad: { text: 'fixed the bug', why: 'Reviewers can’t tell what changed, why, or whether it works, so the PR waits.' },
    good: [{ b: 'What: ' }, { n: 1, text: 'Fall back to UTC when a date has no timezone.' }, '\n', { b: 'Why: ' }, { n: 2, text: 'Fixes #482' }, '\n', { b: 'How tested: ' }, { n: 3, text: 'Added a unit test for dates without a timezone. All tests pass locally.' }],
    tips: [
      { title: 'What changed', text: 'One line a reviewer can understand without reading the code.' },
      { title: 'Link the issue', text: 'Writing “Fixes #482” links the PR, and GitHub closes the issue when the PR is merged.' },
      { title: 'How you tested it', text: 'Say what you ran. It’s the first thing a reviewer wants to know.' },
    ],
    template: 'pr-description',
  },
  {
    id: 'follow',
    tab: 'Following up',
    icon: Clock,
    where: 'A comment on your PR, after about a week of silence',
    bad: { text: 'Any update??', why: 'It sounds impatient and gives nothing new. Many maintainers are volunteers.' },
    good: ['Hi! Gently checking in on this when you have time. ', { n: 1, text: 'I’ve rebased on the latest main' }, ' ', { n: 2, text: 'and all checks pass.' }, ' ', { n: 3, text: 'Happy to make any changes you’d like.' }],
    tips: [
      { title: 'Do the easy part first', text: 'Bring your branch up to date before you ask, so it’s ready to merge.' },
      { title: 'Show it’s ready', text: 'Green checks tell the maintainer there’s nothing to fix first.' },
      { title: 'Stay open', text: 'Make it easy to say yes, or to ask you for changes.' },
    ],
    template: 'follow-up',
  },
]

/** A message drawn like a GitHub comment. */
function Comment({ children, tone }: { children: React.ReactNode; tone: 'good' | 'bad' }) {
  return (
    <div className={cx('overflow-hidden rounded-xl border bg-bg/60', tone === 'good' ? 'border-success/40' : 'border-danger/30')}>
      <div className="flex items-center gap-2 border-b border-line bg-surface-2/70 px-3 py-2 text-xs">
        <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-level-soft font-mono text-[9px] font-bold text-level">
          you
        </span>
        <span className="font-semibold">you</span>
        <span className="text-muted">commented just now</span>
        <span className={cx('ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold', tone === 'good' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
          {tone === 'good' ? <Check aria-hidden className="h-3 w-3" strokeWidth={3} /> : <X aria-hidden className="h-3 w-3" strokeWidth={3} />}
          {tone === 'good' ? 'Do' : 'Don’t'}
        </span>
      </div>
      <div className="px-4 py-3 text-sm leading-7 whitespace-pre-wrap">{children}</div>
    </div>
  )
}

/** How to write the three messages every contributor sends: a weak example, an annotated good one, and the template. */
export default function WriteItRight({ templates }: { templates: Template[] }) {
  const [at, setAt] = useState(0)
  const [hot, setHot] = useState<number | null>(null)
  const m = MOMENTS[at]
  const template = templates.find((t) => t.id === m.template)

  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-surface">
      {/* The three moments */}
      <div role="tablist" aria-label="Messages" className="flex overflow-x-auto border-b border-line">
        {MOMENTS.map((x, i) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={i === at}
            onClick={() => {
              setAt(i)
              setHot(null)
            }}
            className={cx('relative flex min-w-max flex-1 items-center justify-center gap-2 px-4 py-3.5 text-sm font-semibold transition-colors', i === at ? 'text-fg' : 'text-muted hover:text-fg')}
          >
            <x.icon aria-hidden className={cx('h-4 w-4', i === at && 'text-accent')} />
            {x.tab}
            {i === at && <span className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-accent" />}
          </button>
        ))}
      </div>

      <div key={m.id} role="tabpanel" aria-label={m.tab} className="grid animate-fade-up gap-6 p-5 sm:p-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-4">
          <p className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase">{m.where}</p>
          {/* The good example, with numbered parts */}
          <Comment tone="good">
            {m.good.map((p, i) =>
              typeof p === 'string' ? (
                <span key={i}>{p}</span>
              ) : 'b' in p ? (
                <strong key={i}>{p.b}</strong>
              ) : (
                <span
                  key={i}
                  onMouseEnter={() => setHot(p.n)}
                  onMouseLeave={() => setHot(null)}
                  className={cx('rounded px-0.5 transition-colors duration-200', hot === p.n ? 'bg-accent text-accent-fg' : 'bg-accent-soft')}
                >
                  <sup aria-hidden className={cx('mr-0.5 font-mono text-[10px] font-bold', hot === p.n ? 'text-accent-fg' : 'text-accent')}>
                    {p.n}
                  </sup>
                  {p.text}
                </span>
              ),
            )}
          </Comment>
          {/* The weak one, smaller */}
          <div className="opacity-90">
            <Comment tone="bad">
              <span className="text-muted line-through decoration-danger/60">{m.bad.text}</span>
            </Comment>
            <p className="mt-2 flex gap-2 text-xs text-muted">
              <X aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" />
              {m.bad.why}
            </p>
          </div>
        </div>

        {/* What makes the good one work */}
        <div className="flex flex-col">
          <p className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase">Why it works</p>
          <ol className="mt-3 space-y-2">
            {m.tips.map((t, i) => (
              <li
                key={t.title}
                onMouseEnter={() => setHot(i + 1)}
                onMouseLeave={() => setHot(null)}
                className={cx('flex gap-3 rounded-xl border p-3 transition-colors duration-200', hot === i + 1 ? 'border-accent bg-accent-soft' : 'border-line')}
              >
                <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-xs font-bold transition-colors', hot === i + 1 ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-accent')}>{i + 1}</span>
                <span>
                  <span className="block text-sm font-semibold">{t.title}</span>
                  <span className="block text-sm text-muted">{t.text}</span>
                </span>
              </li>
            ))}
          </ol>
          {template && (
            <div className="mt-auto flex items-center justify-between gap-3 pt-5">
              <span className="text-xs text-muted">Want a starting point?</span>
              <CopyButton text={template.text} label="Copy the template" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
