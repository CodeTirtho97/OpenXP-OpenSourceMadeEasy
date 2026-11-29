import { useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Sparkles, X } from 'lucide-react'
import { updateMe } from '../../api/account'
import { usePlan } from '../../hooks/useMe'
import type { Me } from '../../types/user'
import { cx } from '../../utils/cx'
import { MORE_LANGUAGES, POPULAR_LANGUAGES, TECH_STACK, WORK_KINDS } from '../../utils/stack'
import { buttonClass } from '../ui/buttonClass'
import { fieldClass } from '../ui/fieldClass'
import { SaveState } from './autosave'
import { useAutosave } from './useAutosave'
import Section, { type SectionMeta } from './Section'
import TechLogo from './TechLogo'

// Languages and kinds of work come from utils/stack, shared with Explore's search panel

type Stack = { preferredLangs: string[]; preferredTech: string[]; preferredWork: string[] }

const toggleIn = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

/** A sub-heading inside the section: a mono label (with an "Optional" tag when it is), and a short line on what it does */
function Group({ title, note, optional = false, children }: { title: string; note: string; optional?: boolean; children: ReactNode }) {
  return (
    <div className="border-t border-dashed border-line pt-5 first:border-t-0 first:pt-0">
      <p className="flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
        {title}
        {optional && <span className="rounded-full border border-level/40 bg-level-soft px-2 py-px font-sans text-[10px] font-semibold tracking-wide text-level normal-case">Optional</span>}
      </p>
      <p className="mt-0.5 mb-3 text-xs text-muted">{note}</p>
      {children}
    </div>
  )
}

/** A pressable chip with a logo or icon. */
function Chip({ on, onClick, label, children }: { on: boolean; onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-all duration-150 hover:-translate-y-0.5',
        on ? 'border-accent bg-accent-soft font-semibold text-accent shadow-[0_0_14px_-6px_var(--accent)]' : 'border-line text-fg hover:border-line-strong',
      )}
    >
      {children}
      {label}
    </button>
  )
}

/**
 * What you like to work with: languages (required for good matches), frameworks and tools, and kinds of work.
 * All three shape the Top 3 and Explore's "recommended" order; the last two only add a nudge, never hide issues.
 */
export default function StackSection({ me, meta, n }: { me: Me; meta: SectionMeta; n: number }) {
  const queryClient = useQueryClient()
  const { data: plan } = usePlan()
  const [stack, setStack] = useState<Stack>({ preferredLangs: me.preferredLangs, preferredTech: me.preferredTech ?? [], preferredWork: me.preferredWork ?? [] })
  const [custom, setCustom] = useState('')
  const save = useMutation({ mutationFn: (s: Stack) => updateMe(s), onSuccess: (user) => queryClient.setQueryData(['me'], { user }) })
  const { status, retry } = useAutosave(stack, (v) => save.mutateAsync(v))

  const langs = stack.preferredLangs
  const set = (key: keyof Stack, value: string[]) => setStack((s) => ({ ...s, [key]: value }))
  const perSearch = plan?.limits.maxLanguagesPerSearch ?? null
  function add(e: FormEvent) {
    e.preventDefault()
    const v = custom.trim()
    if (v && !langs.some((l) => l.toLowerCase() === v.toLowerCase())) set('preferredLangs', [...langs, v])
    setCustom('')
  }

  return (
    <Section
      meta={meta}
      n={n}
      status={<SaveState status={status} retry={retry} />}
      help={
        <>
          <strong>Languages</strong> pick your Top 3 and starter issues, and fill in Explore's language filter.
          {perSearch !== null && <> Your plan searches up to {perSearch} at a time.</>} <strong>Frameworks and tools</strong> and <strong>kind of work</strong> are optional: matching issues move up
          your list and show why (e.g. "uses React", "docs work"). They never hide anything.
        </>
      }
    >
      <div className="space-y-6">
        <Group title="Languages" note="The ones you want to contribute in. This matters most.">
          <div className="min-h-14 rounded-2xl border border-line bg-bg/50 p-3">
            {langs.length === 0 ? (
              <p className="flex items-center gap-2 px-1 py-2 text-sm text-muted">
                <Sparkles aria-hidden className="h-4 w-4 text-accent" /> Nothing picked yet. Choose below and your matches start fitting you.
              </p>
            ) : (
              <ul className="flex flex-wrap gap-2" aria-label="Your languages">
                {langs.map((l) => (
                  <li key={l} className="animate-pop">
                    <button
                      type="button"
                      onClick={() => set('preferredLangs', toggleIn(langs, l))}
                      aria-label={`Remove ${l}`}
                      className="group inline-flex items-center gap-2 rounded-full border border-accent/50 bg-accent-soft py-1 pr-2 pl-2 text-sm font-semibold text-accent transition-colors hover:border-danger/50 hover:bg-danger-soft hover:text-danger"
                    >
                      <TechLogo name={l} />
                      {l}
                      <X aria-hidden className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:rotate-90 group-hover:opacity-100" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {perSearch !== null && langs.length > perSearch && (
            <p className="mt-2 text-xs text-warn">
              You picked {langs.length}; your plan searches {perSearch} at a time. Explore will ask which {perSearch} to use.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {POPULAR_LANGUAGES.map((l) => (
              <Chip key={l} on={langs.includes(l)} onClick={() => set('preferredLangs', toggleIn(langs, l))} label={l}>
                <TechLogo name={l} />
              </Chip>
            ))}
          </div>
          <form onSubmit={add} className="mt-3 flex flex-wrap gap-2">
            <input className={cx(fieldClass, 'w-56')} placeholder="Another language…" aria-label="Other language" list="more-languages" value={custom} onChange={(e) => setCustom(e.target.value)} />
            <datalist id="more-languages">
              {MORE_LANGUAGES.filter((m) => !langs.includes(m)).map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            <button type="submit" disabled={!custom.trim()} className={buttonClass('secondary', 'md')}>
              <Plus aria-hidden className="h-4 w-4" />
              Add
            </button>
          </form>
        </Group>

        <Group title="Frameworks and tools" optional note="Repos built with these move up your matches.">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Frameworks and tools">
            {TECH_STACK.map((t) => (
              <Chip key={t.id} on={stack.preferredTech.includes(t.id)} onClick={() => set('preferredTech', toggleIn(stack.preferredTech, t.id))} label={t.name}>
                <TechLogo name={t.id} />
              </Chip>
            ))}
          </div>
        </Group>

        <Group title="Kind of work" optional note="Issues of these kinds move up your matches.">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="group" aria-label="Kind of work">
            {WORK_KINDS.map((w) => {
              const on = stack.preferredWork.includes(w.id)
              return (
                <button
                  key={w.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set('preferredWork', toggleIn(stack.preferredWork, w.id))}
                  className={cx(
                    'group flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-all duration-200 hover:-translate-y-0.5',
                    on ? 'border-accent bg-accent-soft shadow-[0_0_18px_-10px_var(--accent)]' : 'border-line hover:border-line-strong',
                  )}
                >
                  <w.icon aria-hidden className={cx('h-5 w-5 transition-transform duration-300 group-hover:-rotate-12', on ? 'text-accent' : 'text-muted')} />
                  <span className={cx('text-sm font-semibold', on && 'text-accent')}>{w.name}</span>
                  <span className="text-[11px] text-muted">{w.blurb}</span>
                </button>
              )
            })}
          </div>
        </Group>
      </div>
    </Section>
  )
}
