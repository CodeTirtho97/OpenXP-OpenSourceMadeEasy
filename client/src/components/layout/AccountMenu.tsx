import { useEffect, useRef, useState, type ComponentType, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { NavLink } from 'react-router'
import { ChevronDown, ChevronRight, Crown, LogOut, Settings, ShieldCheck, type LucideProps } from 'lucide-react'
import type { Me } from '../../types/user'
import { cx } from '../../utils/cx'
import PlanBadge from '../plans/PlanBadge'
import UsageMeter from '../plans/UsageMeter'
import ProgressBar from '../ui/ProgressBar'
import Tooltip from '../ui/Tooltip'

const item = 'group/item flex w-full items-center gap-2.5 rounded-lg border border-transparent px-3 py-2 text-sm transition-all duration-150 outline-none'

/** The GitHub avatar, or the login's first letter when there's none or it fails to load. */
function Avatar({ me, className }: { me: Me; className: string }) {
  const [failed, setFailed] = useState(!me.avatarUrl)
  if (failed) return <span className={cx('grid shrink-0 place-items-center bg-accent-soft font-mono font-bold text-accent uppercase', className)}>{me.login.slice(0, 1)}</span>
  return <img src={me.avatarUrl} alt="" onError={() => setFailed(true)} className={cx('shrink-0 object-cover', className)} />
}

/**
 * A menu link. Hover and keyboard focus tint it in the accent, colour the icon and slide in an arrow.
 * The page you're on stays tinted, with a dot instead of the arrow.
 */
function MenuLink({ to, icon: Icon, onClick, children }: { to: string; icon: ComponentType<LucideProps>; onClick: () => void; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      role="menuitem"
      onClick={onClick}
      className={({ isActive }) =>
        cx(
          item,
          isActive
            ? 'border-accent/40 bg-accent-soft font-semibold text-accent'
            : 'text-fg hover:border-accent/30 hover:bg-accent-soft hover:text-accent focus-visible:border-accent/30 focus-visible:bg-accent-soft focus-visible:text-accent',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon aria-hidden className={cx('h-4 w-4 transition-all duration-200 group-hover/item:scale-110', isActive ? 'text-accent' : 'text-muted group-hover/item:text-accent group-focus-visible/item:text-accent')} />
          <span className="flex-1">{children}</span>
          {isActive ? (
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_6px_var(--accent)]" />
          ) : (
            <ChevronRight aria-hidden className="h-3.5 w-3.5 -translate-x-1 opacity-0 transition-all duration-200 group-hover/item:translate-x-0 group-hover/item:opacity-100 group-focus-visible/item:translate-x-0 group-focus-visible/item:opacity-100" />
          )}
        </>
      )}
    </NavLink>
  )
}

/** The avatar inside a ring that fills with progress to the next level (full at the top level). */
function AvatarRing({ me }: { me: Me }) {
  const r = 16
  const c = 2 * Math.PI * r
  const pct = me.progress.nextLevel === null ? 100 : me.progress.percent
  return (
    <span className="relative grid h-9 w-9 shrink-0 place-items-center">
      <svg viewBox="0 0 36 36" aria-hidden className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="2.5" className="stroke-line" />
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          className="stroke-level transition-[stroke-dashoffset] duration-700"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(pct, 4) / 100)}
        />
      </svg>
      <Avatar me={me} className="h-7 w-7 rounded-full text-xs" />
    </span>
  )
}

/** The account button's tooltip: who you are, your level, and what the next one takes. */
function AccountTip({ me }: { me: Me }) {
  const p = me.progress
  return (
    <span className="block min-w-44">
      <span className="block font-mono font-semibold">@{me.login}</span>
      <span className="mt-0.5 block font-semibold text-level">
        L{p.level} {p.name}
      </span>
      <span className="mt-1 block text-muted">
        {p.nextLevel ? (
          <>
            <span className="font-mono font-semibold text-xp">{p.pointsNeeded.toLocaleString()} XP</span> to unlock L{p.nextLevel} {p.nextName}
          </>
        ) : (
          'Top level reached'
        )}
      </span>
    </span>
  )
}

/** Avatar button with a dropdown: level, plan, today's searches, Settings, Admin and Sign out. */
export default function AccountMenu({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  // Close on outside click; Escape closes and puts focus back on the avatar button
  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Opening the menu moves focus to its first item, so the keyboard can carry on from there
  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [open])

  /** Menu keys: up and down move between items (wrapping round), Home and End jump, Tab leaves and closes. */
  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') return setOpen(false)
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const at = items.indexOf(document.activeElement as HTMLElement)
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key]
    if (to === undefined || !items.length) return
    e.preventDefault()
    items[(to + items.length) % items.length].focus()
  }

  const close = () => setOpen(false)
  const p = me.progress

  return (
    <div ref={ref} className="relative">
      <Tooltip align="end" hidden={open} content={<AccountTip me={me} />}>
        <button
          ref={button}
          type="button"
          aria-label="Account menu"
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((o) => !o)}
          className={cx(
            'group flex items-center gap-2 rounded-full border py-0.5 pr-2.5 pl-0.5 transition-all duration-200',
            open ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong hover:bg-surface-2/60',
          )}
        >
          <AvatarRing me={me} />
          {/* Name and level, on wide screens */}
          <span className="hidden flex-col items-start leading-tight xl:flex">
            <span className="max-w-28 truncate text-xs font-semibold">{me.login}</span>
            <span className="font-mono text-[10px] text-level">{p.name}</span>
          </span>
          <ChevronDown aria-hidden className={cx('h-3.5 w-3.5 text-muted transition-transform duration-200 group-hover:text-fg', open && 'rotate-180 text-accent')} />
        </button>
      </Tooltip>

      {open && (
        <div ref={menu} role="menu" aria-label="Account" onKeyDown={onMenuKey} className="absolute right-0 z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] origin-top-right animate-pop rounded-2xl border border-line bg-surface p-2 shadow-2xl shadow-black/20">
          <div className="flex items-center gap-3 px-3 pt-2 pb-3">
            <Avatar me={me} className="h-10 w-10 rounded-xl text-sm ring-1 ring-line" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono text-sm font-semibold">{me.login}</p>
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <span className="text-level">
                  L{p.level} {p.name}
                </span>
                <span aria-hidden className="text-line-strong">
                  |
                </span>
                <span className="font-mono text-xp">{me.totalPoints} XP</span>
              </p>
            </div>
            <PlanBadge plan={me.plan} />
          </div>
          <div className="px-3 pb-3">
            <ProgressBar value={p.nextLevel ? p.percent : 100} label="Progress to the next level" tone="level" size="sm" />
            <p className="mt-1.5 font-mono text-[10px] text-muted">{p.nextLevel ? `${p.pointsNeeded} XP to L${p.nextLevel} ${p.nextName}` : 'Top level reached'}</p>
          </div>
          <div className="border-y border-line px-3 py-2.5 [&>span]:flex-wrap [&>span]:gap-y-1.5 [&>span>span:last-child]:whitespace-nowrap">
            <UsageMeter />
          </div>
          <div className="space-y-0.5 pt-1.5">
            <MenuLink to="/settings" icon={Settings} onClick={close}>
              Settings
            </MenuLink>
            <MenuLink to="/plans" icon={Crown} onClick={close}>
              {me.plan === 'free' ? 'Compare plans' : 'Plans'}
            </MenuLink>
            {me.isAdmin && (
              <MenuLink to="/admin" icon={ShieldCheck} onClick={close}>
                Admin
              </MenuLink>
            )}
            <div className="my-1 border-t border-line" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close()
                onSignOut()
              }}
              className={cx(item, 'text-danger hover:border-danger/30 hover:bg-danger-soft focus-visible:border-danger/30 focus-visible:bg-danger-soft')}
            >
              <LogOut aria-hidden className="h-4 w-4 transition-transform duration-200 group-hover/item:translate-x-0.5" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
