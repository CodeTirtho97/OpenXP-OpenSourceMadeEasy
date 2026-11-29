import { useState } from 'react'
import { Check, Monitor, Moon, Sun, type LucideProps } from 'lucide-react'
import type { ComponentType } from 'react'
import { useCalm } from '../../hooks/useCalm'
import { useTheme, type ThemePref } from '../../hooks/useTheme'
import { cx } from '../../utils/cx'
import Toggle from '../ui/Toggle'
import { SaveState } from './autosave'
import type { SaveStatus } from './useAutosave'
import Section, { type SectionMeta } from './Section'
import { radioKeys, radioTabIndex } from '../../hooks/radioGroup'

// Each preview is drawn in its own theme's colours, whatever theme is on screen now
const PALETTE = {
  dark: { bg: '#07090d', surface: '#0d1117', line: '#222b38', fg: '#e6edf3', muted: '#8b98a9', accent: '#a3f763', xp: '#ffc94d', level: '#4fd8ff' },
  light: { bg: '#f3efe6', surface: '#fffdf8', line: '#d8cfbd', fg: '#1b1813', muted: '#655c4f', accent: '#2337e6', xp: '#c2410c', level: '#6d28d9' },
}

/** A tiny drawing of the app in one theme: header bar, a card with an XP bar and a button. */
function Mini({ theme }: { theme: 'dark' | 'light' }) {
  const c = PALETTE[theme]
  return (
    <span aria-hidden className="block h-full w-full p-2.5" style={{ background: c.bg, backgroundImage: `linear-gradient(${c.line}55 1px, transparent 1px), linear-gradient(90deg, ${c.line}55 1px, transparent 1px)`, backgroundSize: '10px 10px' }}>
      <span className="flex items-center gap-1">
        <span className="h-2 w-2 rounded-sm" style={{ background: c.accent }} />
        <span className="h-1.5 w-8 rounded-full" style={{ background: c.fg, opacity: 0.8 }} />
        <span className="ml-auto h-1.5 w-5 rounded-full" style={{ background: c.muted, opacity: 0.6 }} />
      </span>
      <span className="mt-2 block rounded-md border p-2" style={{ background: c.surface, borderColor: c.line }}>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded" style={{ background: c.level, opacity: 0.85 }} />
          <span className="h-1.5 w-10 rounded-full" style={{ background: c.fg, opacity: 0.8 }} />
        </span>
        <span className="mt-2 block h-1.5 w-full overflow-hidden rounded-full" style={{ background: c.line }}>
          <span className="block h-full w-3/5 rounded-full" style={{ background: c.xp }} />
        </span>
        <span className="mt-2 block h-3 w-12 rounded" style={{ background: c.accent }} />
      </span>
    </span>
  )
}

const CHOICES: { pref: ThemePref; name: string; blurb: string; icon: ComponentType<LucideProps> }[] = [
  { pref: 'dark', name: 'Dark', blurb: 'Terminal: lime, gold, cyan', icon: Moon },
  { pref: 'light', name: 'Light', blurb: 'Blueprint: paper, cobalt, orange', icon: Sun },
  { pref: 'system', name: 'Match my system', blurb: 'Follows your device', icon: Monitor },
]

const PREFS = CHOICES.map((c) => c.pref)

/** Theme and motion. Saved in this browser only (they're about this screen, not your account). */
export default function AppearanceSection({ meta, n }: { meta: SectionMeta; n: number }) {
  const { pref, setPref } = useTheme()
  const { calm, setCalm } = useCalm()
  const [status, setStatus] = useState<SaveStatus>('idle')
  const done = (fn: () => void) => {
    fn()
    setStatus('saved')
  }

  return (
    <Section
      meta={meta}
      n={n}
      status={<SaveState status={status} local />}
      help={
        <>
          How OpenXP looks on <strong>this device</strong>. It's saved in this browser, not your account, so your phone and laptop can differ. <strong>Match my system</strong>{' '}
          follows your device's light/dark setting, even when it switches at sunset. <strong>Calmer animations</strong> stops the looping and decorative motion.
        </>
      }
    >
      <div role="radiogroup" aria-label="Theme" onKeyDown={radioKeys(PREFS, pref, (p) => done(() => setPref(p)))} className="grid gap-3 sm:grid-cols-3">
        {CHOICES.map((ch) => {
          const on = pref === ch.pref
          return (
            <button
              key={ch.pref}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={radioTabIndex(PREFS, pref, ch.pref)}
              onClick={() => done(() => setPref(ch.pref))}
              className={cx(
                'group overflow-hidden rounded-2xl border-2 text-left transition-all duration-200 hover:-translate-y-0.5',
                on ? 'border-accent shadow-[0_0_24px_-10px_var(--accent)]' : 'border-line hover:border-line-strong',
              )}
            >
              <span className="relative block h-28 overflow-hidden border-b border-line">
                {ch.pref === 'system' ? (
                  <span className="flex h-full">
                    <span className="h-full w-1/2 overflow-hidden">
                      <Mini theme="dark" />
                    </span>
                    <span className="h-full w-1/2 overflow-hidden">
                      <Mini theme="light" />
                    </span>
                  </span>
                ) : (
                  <Mini theme={ch.pref} />
                )}
                {on && (
                  <span className="absolute top-2 right-2 grid h-6 w-6 animate-pop place-items-center rounded-full bg-accent text-accent-fg shadow-lg">
                    <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className="flex items-center gap-2.5 p-3">
                <ch.icon aria-hidden className={cx('h-4 w-4 transition-transform duration-300 group-hover:rotate-12', on ? 'text-accent' : 'text-muted')} />
                <span>
                  <span className={cx('block text-sm font-semibold', on && 'text-accent')}>{ch.name}</span>
                  <span className="block text-xs text-muted">{ch.blurb}</span>
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-bg/50 p-4">
        <Toggle checked={calm} onChange={(v) => done(() => setCalm(v))} hint="Stops page motion like fades, pops and count-ups. Drawings keep moving, but slower and gentler. Your device's 'reduce motion' setting stops everything.">
          <span className="font-semibold">Calmer animations</span>
        </Toggle>
      </div>
    </Section>
  )
}
