import { useState } from 'react'
import { ChevronDown, Hourglass, Mail, Send } from 'lucide-react'
import type { PlanName } from '../../types/user'
import { cx } from '../../utils/cx'
import { fieldClass } from '../ui/fieldClass'
import CopyButton from '../ui/CopyButton'
import { proRequestMail } from './proRequestMail'

// What people might want Pro for (ticked items go into the email)
const NEEDS = ['More fresh searches a day', 'More issues in progress at once', 'Saved filter presets', 'More PR syncs a day', 'Preparing for GSoC or an internship']

/**
 * "Request Pro": a collapsible form that opens the user's mail app with a ready-made request to the admin.
 * The address comes from the server (PRO_REQUEST_EMAIL), never from the code; without it, a plain "invite-only for now" note shows instead.
 */
export default function RequestPro({ email, login, plan }: { email: string | null; login?: string; plan: PlanName | null }) {
  const [open, setOpen] = useState(false)
  const [who, setWho] = useState(login ?? '')
  const [needs, setNeeds] = useState<string[]>([])
  const [about, setAbout] = useState('')
  const mail = proRequestMail({ login: who, plan, needs, about })
  const href = email ? `mailto:${email}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}` : undefined
  const toggle = (n: string) => setNeeds((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]))

  // No request address configured: say so plainly, with nothing to click into
  if (!email)
    return (
      <p className="flex items-start gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-left">
        <Hourglass aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-xp" />
        <span>
          <span className="block text-sm font-semibold">Early access is invite-only for now</span>
          <span className="block text-xs text-muted">Requests open soon. Pro will be available to everyone later.</span>
        </span>
      </p>
    )

  return (
    <div className="rounded-xl border border-xp/40 bg-xp-soft/40">
      <button type="button" aria-expanded={open} aria-controls="request-pro" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <Mail aria-hidden className="h-4 w-4 shrink-0 text-xp" />
        <span className="flex-1">
          <span className="block text-sm font-semibold">Request early access</span>
          <span className="block text-xs text-muted">Pro is in beta. Ask the admin to add you as a tester.</span>
        </span>
        <ChevronDown aria-hidden className={cx('h-4 w-4 shrink-0 text-muted transition-transform duration-300', open && 'rotate-180')} />
      </button>

      {open && (
        <div id="request-pro" className="animate-fade-up border-t border-xp/30 px-4 py-4">
          <div className="space-y-4 text-sm">
            <label className="flex flex-col gap-1">
              Your GitHub username
              <input className={fieldClass} value={who} onChange={(e) => setWho(e.target.value)} placeholder="octocat" readOnly={Boolean(login)} />
            </label>
            <fieldset>
              <legend className="mb-2">What would you use Pro for?</legend>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {NEEDS.map((n) => (
                  <label key={n} className="flex items-center gap-2 text-muted">
                    <input type="checkbox" checked={needs.includes(n)} onChange={() => toggle(n)} className="accent-xp" />
                    {n}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex flex-col gap-1">
              A line about you (optional)
              <textarea className={cx(fieldClass, 'min-h-20 resize-y')} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="e.g. I contribute to Python projects most weekends and I'm aiming for GSoC." maxLength={600} />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <a href={href} className="inline-flex items-center gap-1.5 rounded-lg bg-xp px-3.5 py-2 font-semibold text-bg hover:brightness-110">
                <Send aria-hidden className="h-4 w-4" /> Open email to the admin
              </a>
              <span className="text-xs text-muted">
                No mail app? Write to <span className="font-mono text-fg">{email}</span>
              </span>
              <CopyButton text={`${mail.subject}\n\n${mail.body}`} label="Copy the message" />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
