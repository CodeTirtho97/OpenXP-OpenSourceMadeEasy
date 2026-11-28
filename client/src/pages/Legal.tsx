import type { ComponentType, ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Check, Cookie, Fingerprint, KeyRound, ScrollText, Server, ShieldCheck, Trophy, X, type LucideProps } from 'lucide-react'
import { useScrollSpy } from '../hooks/useScrollSpy'
import { cx } from '../utils/cx'

const UPDATED = 'November 2026'
type Icon = ComponentType<LucideProps>
type Section = { id: string; title: string; body: ReactNode }

/* ---------- Shared page frame: calm and readable, no motion ---------- */

function LegalPage({
  eyebrow,
  title,
  icon: TitleIcon,
  intro,
  tldr,
  sections,
  other,
}: {
  eyebrow: string
  title: string
  icon: Icon
  intro: ReactNode
  tldr: string[]
  sections: Section[]
  other: { to: string; label: string; text: string }
}) {
  const active = useScrollSpy(sections.map((s) => s.id))
  const withContents = sections.length > 1

  return (
    <div className="mx-auto max-w-5xl">
      <header className="border-b border-line pb-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">{eyebrow}</p>
        <h1 className="mt-2 flex items-center gap-3 text-4xl font-bold tracking-tight">
          <TitleIcon aria-hidden className="h-8 w-8 text-accent" />
          {title}
        </h1>
        <p className="mt-2 font-mono text-xs text-muted">Last updated {UPDATED}</p>
        <p className="mt-5 max-w-2xl text-lg text-muted">{intro}</p>
        <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="In short">
          {tldr.map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <Check aria-hidden className="h-4 w-4 text-success" />
              {t}
            </li>
          ))}
        </ul>
      </header>

      <div className={cx('mt-10 grid gap-10', withContents ? 'lg:grid-cols-[220px_1fr]' : 'max-w-3xl')}>
        {withContents && (
          <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">On this page</p>
            <ol className="mt-3 flex flex-wrap gap-1 lg:flex-col lg:flex-nowrap lg:gap-0 lg:border-l lg:border-line">
              {sections.map((s, i) => {
                const on = s.id === active
                return (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      aria-current={on ? 'location' : undefined}
                      className={cx(
                        'flex gap-2 px-3 py-1.5 text-sm transition-colors lg:-ml-px lg:border-l-2',
                        on ? 'font-semibold text-fg lg:border-accent' : 'text-muted hover:text-fg lg:border-transparent',
                      )}
                    >
                      <span className="font-mono text-xs text-muted">{i + 1}.</span>
                      {s.title}
                    </a>
                  </li>
                )
              })}
            </ol>
          </nav>
        )}

        <article className="min-w-0 space-y-12">
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-24">
              <h2 id={`${s.id}-title`} className="flex items-baseline gap-3 text-2xl font-bold tracking-tight">
                {withContents && (
                  <span aria-hidden className="font-mono text-base font-normal text-muted">
                    {i + 1}.
                  </span>
                )}
                {s.title}
              </h2>
              <div className="mt-4 leading-relaxed text-muted [&_strong]:font-semibold [&_strong]:text-fg">{s.body}</div>
            </section>
          ))}

          <p className="border-t border-line pt-6 text-sm text-muted">
            See also:{' '}
            <Link to={other.to} className="group inline-flex items-center gap-1 font-semibold text-accent hover:underline" aria-label={`Read next: ${other.label}`}>
              {other.label}
              <ArrowRight aria-hidden className="h-3.5 w-3.5" />
            </Link>{' '}
            · {other.text}
          </p>
        </article>
      </div>
    </div>
  )
}

/** A list item with a small, quiet icon in front. */
function Item({ icon: I, children }: { icon: Icon; children: ReactNode }) {
  return (
    <li className="flex gap-3 py-3">
      <I aria-hidden className="mt-1 h-4 w-4 shrink-0 text-muted" />
      <p>{children}</p>
    </li>
  )
}

/* ---------- Privacy ---------- */

/** Plain-language privacy page (plan §13.7). */
export function Privacy() {
  const sections: Section[] = [
    {
      id: 'store',
      title: 'What we store',
      body: (
        <ul className="divide-y divide-line">
          <Item icon={Fingerprint}>
            <strong>Your GitHub identity:</strong> your numeric GitHub id, username and avatar URL, so we know who you are.
          </Item>
          <Item icon={KeyRound}>
            <strong>Your GitHub access token,</strong> encrypted (AES-256-GCM) and never shown to anyone, so OpenXP can read public GitHub data on your behalf (searching issues, checking your pull requests). It only has read access to your public profile.
          </Item>
          <Item icon={Trophy}>
            <strong>Your progress:</strong> XP, level, the issues you saved or claimed, your pull requests and their scores, your resume bullets, your settings (languages, weekly goal, saved filters), and daily usage counts for plan limits.
          </Item>
          <Item icon={Server}>
            <strong>Public GitHub data</strong> about repositories and issues (titles, labels, stars, activity), shared by all users as a cache.
          </Item>
          <Item icon={Cookie}>
            <strong>A session cookie</strong> that keeps you signed in for up to 30 days. No tracking or advertising cookies.
          </Item>
          <Item icon={ScrollText}>
            <strong>Server logs</strong> (the page requested, the time it took, your user id). They never include your token.
          </Item>
        </ul>
      ),
    },
    {
      id: 'never',
      title: 'What we never do',
      body: (
        <ul className="space-y-2">
          {[
            'We never write to GitHub for you: no comments, pull requests, stars, assignments or anything else.',
            'We never sell or share your data, and we never use it for advertising.',
            'We never read your private repositories.',
          ].map((t) => (
            <li key={t} className="flex gap-3">
              <X aria-hidden className="mt-1 h-4 w-4 shrink-0 text-danger" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      id: 'source',
      title: 'Where the data comes from',
      body: <p>Everything about repositories, issues and pull requests comes from GitHub's public APIs, read with your token.</p>,
    },
    {
      id: 'delete',
      title: 'Delete everything',
      body: (
        <p className="border-l-2 border-danger/60 pl-4">
          In{' '}
          <Link to="/settings" className="font-semibold text-accent underline underline-offset-2">
            Settings
          </Link>
          , "Delete account" permanently removes your account, XP, claims, pull requests, saved filters and usage records, signs you out on every device, and revokes OpenXP's access to your GitHub account. You can also revoke
          access any time in your GitHub settings under Applications.
        </p>
      ),
    },
  ]

  return (
    <LegalPage
      eyebrow="// privacy policy"
      title="Privacy"
      icon={ShieldCheck}
      intro="OpenXP helps you find open-source issues and track your contributions. Here is exactly what it keeps and why."
      tldr={['Read-only on GitHub', 'No ads, no tracking', 'Delete anytime']}
      sections={sections}
      other={{ to: '/terms', label: 'Terms', text: 'the house rules, in six short points.' }}
    />
  )
}

/* ---------- Terms ---------- */

/** Plain-language terms (plan §13.7). */
export function Terms() {
  const rules: { title: string; text: ReactNode }[] = [
    { title: 'Free and as is', text: 'OpenXP is a free tool, provided as is. It may have bugs or be unavailable at times.' },
    { title: 'XP is a game', text: "XP and levels are a game to help you practise. They are not a certification, and they don't affect anything on GitHub." },
    {
      title: 'Read the issue yourself',
      text: "Difficulty, health and points are estimates. Always read an issue and the project's contributing guide yourself, and follow each project's rules (including any AI policy).",
    },
    { title: 'Be kind to maintainers', text: "Be kind to maintainers. Don't spam issues with requests, and don't open low-effort pull requests to farm XP." },
    { title: 'Plans can change', text: 'Plans and their limits may change. Pro is currently granted by the admin.' },
    {
      title: 'Leave anytime',
      text: (
        <>
          You can stop using OpenXP and delete your data at any time (see{' '}
          <Link to="/privacy" className="font-semibold text-accent underline underline-offset-2">
            Privacy
          </Link>
          ).
        </>
      ),
    },
  ]

  const sections: Section[] = [
    {
      id: 'rules',
      title: 'House rules',
      body: (
        <ol className="divide-y divide-line">
          {rules.map((r, i) => (
            <li key={r.title} className="grid grid-cols-[2rem_1fr] gap-3 py-4">
              <span className="font-mono text-sm text-muted">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <h3 className="font-semibold text-fg">{r.title}</h3>
                <p className="mt-1">{r.text}</p>
              </div>
            </li>
          ))}
        </ol>
      ),
    },
  ]

  return (
    <LegalPage
      eyebrow="// terms of use"
      title="Terms"
      icon={ScrollText}
      intro="Short and plain: how OpenXP works and what we ask of you."
      tldr={['Free to use', 'XP is just a game', 'Respect maintainers']}
      sections={sections}
      other={{ to: '/privacy', label: 'Privacy', text: 'exactly what OpenXP stores, and how to delete it.' }}
    />
  )
}
