import { useEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router'
import { ChevronDown, Crown, LogOut, Settings, ShieldCheck } from 'lucide-react'
import type { Me } from '../types/user'
import { cx } from '../utils/cx'
import PlanBadge from './PlanBadge'
import UsageMeter from './UsageMeter'
import ProgressBar from './ui/ProgressBar'

const item = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors'

/** Avatar button with a dropdown: level, plan, today's searches, Settings, Admin and Sign out. */
export default function AccountMenu({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Close on outside click and Escape
  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const close = () => setOpen(false)
  const p = me.progress

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Account menu"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((o) => !o)}
        className={cx('flex items-center gap-1.5 rounded-xl border py-1 pr-1.5 pl-1 transition-colors', open ? 'border-accent' : 'border-line hover:border-line-strong')}
      >
        <span className="relative">
          <img src={me.avatarUrl} alt="" className="h-7 w-7 rounded-lg" />
          {/* Level pip on the avatar */}
          <span className="absolute -right-1.5 -bottom-1.5 rounded-md border-2 border-bg bg-level px-1 font-mono text-[9px] leading-tight font-bold text-bg">L{me.level}</span>
        </span>
        <ChevronDown aria-hidden className={cx('ml-1 h-3.5 w-3.5 text-muted transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-72 origin-top-right animate-pop rounded-2xl border border-line bg-surface p-2 shadow-2xl shadow-black/20">
          <div className="flex items-center gap-3 px-3 pt-2 pb-3">
            <img src={me.avatarUrl} alt="" className="h-10 w-10 rounded-xl ring-1 ring-line" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono text-sm font-semibold">{me.login}</p>
              <p className="text-xs text-muted">
                L{p.level} {p.name} · <span className="font-mono text-xp">{me.totalPoints} XP</span>
              </p>
            </div>
            <PlanBadge plan={me.plan} />
          </div>
          <div className="px-3 pb-3">
            <ProgressBar value={p.percent} label="Progress to the next level" tone="level" size="sm" />
          </div>
          <div className="border-y border-line px-3 py-2.5">
            <UsageMeter />
          </div>
          <div className="pt-1.5">
            <NavLink to="/settings" role="menuitem" onClick={close} className={cx(item, 'text-fg hover:bg-surface-2')}>
              <Settings aria-hidden className="h-4 w-4 text-muted" />
              Settings
            </NavLink>
            <NavLink to="/plans" role="menuitem" onClick={close} className={cx(item, 'text-fg hover:bg-surface-2')}>
              <Crown aria-hidden className="h-4 w-4 text-xp" />
              {me.plan === 'free' ? 'Compare plans' : 'Plans'}
            </NavLink>
            {me.isAdmin && (
              <NavLink to="/admin" role="menuitem" onClick={close} className={cx(item, 'text-fg hover:bg-surface-2')}>
                <ShieldCheck aria-hidden className="h-4 w-4 text-muted" />
                Admin
              </NavLink>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close()
                onSignOut()
              }}
              className={cx(item, 'text-danger hover:bg-danger-soft')}
            >
              <LogOut aria-hidden className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
