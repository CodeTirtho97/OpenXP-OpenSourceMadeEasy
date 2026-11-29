import type { CSSProperties } from 'react'
import { CalendarCheck2, Fingerprint, Gauge, HardDriveDownload, IdCard, Layers3, Palette, TriangleAlert } from 'lucide-react'
import AppearanceSection from '../components/settings/AppearanceSection'
import DangerSection from '../components/settings/DangerSection'
import DataSection from '../components/settings/DataSection'
import GoalSection from '../components/settings/GoalSection'
import PlanSection from '../components/settings/PlanSection'
import ProfileSection from '../components/settings/ProfileSection'
import SecuritySection from '../components/settings/SecuritySection'
import type { SectionMeta } from '../components/settings/Section'
import StackSection from '../components/settings/StackSection'
import Reveal from '../components/ui/Reveal'
import { useMe } from '../hooks/useMe'
import { useScrollSpy } from '../hooks/useScrollSpy'
import { cx } from '../utils/cx'

const SECTIONS: SectionMeta[] = [
  { id: 'profile', title: 'Your profile', short: 'player card', icon: IdCard, tone: 'text-level' },
  { id: 'stack', title: 'Your stack', short: 'languages, tools, work', icon: Layers3, tone: 'text-accent' },
  { id: 'goal', title: 'Weekly quest', short: 'goal', icon: CalendarCheck2, tone: 'text-success' },
  { id: 'plan', title: 'Plan and usage', short: 'limits', icon: Gauge, tone: 'text-xp' },
  { id: 'appearance', title: 'Appearance', short: 'theme and motion', icon: Palette, tone: 'text-level' },
  { id: 'data', title: 'Your data', short: 'downloads', icon: HardDriveDownload, tone: 'text-accent' },
  { id: 'security', title: 'GitHub and security', short: 'sign-in', icon: Fingerprint, tone: 'text-success' },
  { id: 'danger', title: 'Delete account', short: 'danger zone', icon: TriangleAlert, tone: 'text-danger' },
]
const meta = (id: string) => SECTIONS.find((s) => s.id === id)!
const num = (id: string) => SECTIONS.findIndex((s) => s.id === id) + 1

/** The section list: sticky on the side on wide screens, a scrolling row of chips on phones. Follows the section you're reading. */
function SectionNav({ active }: { active: string }) {
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  return (
    <nav aria-label="Settings sections" className="lg:sticky lg:top-24 lg:self-start">
      <ol className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
        {SECTIONS.map((s) => {
          const on = s.id === active
          const danger = s.id === 'danger'
          return (
            <li key={s.id} className="shrink-0">
              <a
                href={`#${s.id}`}
                onClick={(e) => {
                  e.preventDefault()
                  go(s.id)
                }}
                aria-current={on ? 'location' : undefined}
                className={cx(
                  'group relative flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm whitespace-nowrap transition-all duration-200',
                  on
                    ? danger
                      ? 'border-danger/40 bg-danger-soft font-semibold text-danger'
                      : 'border-accent/40 bg-accent-soft font-semibold text-accent'
                    : 'border-transparent text-muted hover:border-line hover:bg-surface hover:text-fg',
                )}
              >
                <s.icon aria-hidden className={cx('h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110', !on && danger && 'text-danger/70')} />
                {s.title}
                {on && <span aria-hidden className="absolute top-1/2 -left-px hidden h-5 w-0.5 -translate-y-1/2 rounded-full bg-current lg:block" />}
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/**
 * Settings, as the player's profile: who you are, your stack, the weekly quest, your plan (how you play first),
 * then how the app looks on this device, your data, security, and deleting the account. Everything saves on its own; each section's "?" says what it changes.
 */
export default function Settings() {
  const { me } = useMe()
  const active = useScrollSpy(SECTIONS.map((s) => s.id))
  if (!me) return null

  return (
    <div className="space-y-10">
      <header className="stagger">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted" style={{ '--i': 0 } as CSSProperties}>
          // settings | player profile
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl" style={{ '--i': 1 } as CSSProperties}>
          Make it <span className="text-accent">yours</span>.
        </h1>
        <p className="mt-3 max-w-2xl text-muted" style={{ '--i': 2 } as CSSProperties}>
          Changes save on their own. Not sure what something does? Press the <span className="mx-0.5 inline-grid h-5 w-5 place-items-center rounded-full border border-line-strong font-mono text-[11px]">?</span> next to it.
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[13.5rem_1fr]">
        <SectionNav active={active} />
        <div className="min-w-0 space-y-6">
          <div className="animate-fade-up">
            <ProfileSection me={me} meta={meta('profile')} n={num('profile')} />
          </div>
          <Reveal early>
            <StackSection me={me} meta={meta('stack')} n={num('stack')} />
          </Reveal>
          <Reveal early>
            <GoalSection me={me} meta={meta('goal')} n={num('goal')} />
          </Reveal>
          <Reveal early>
            <PlanSection me={me} meta={meta('plan')} n={num('plan')} />
          </Reveal>
          <Reveal early>
            <AppearanceSection meta={meta('appearance')} n={num('appearance')} />
          </Reveal>
          <Reveal early>
            <DataSection meta={meta('data')} n={num('data')} />
          </Reveal>
          <Reveal early>
            <SecuritySection me={me} meta={meta('security')} n={num('security')} />
          </Reveal>
          <Reveal early>
            <DangerSection me={me} meta={meta('danger')} n={num('danger')} />
          </Reveal>
        </div>
      </div>
    </div>
  )
}
