import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { Trash2, X } from 'lucide-react'
import { deleteAccount } from '../../api/account'
import type { Me } from '../../types/user'
import { cx } from '../../utils/cx'
import { fieldClass } from '../ui/fieldClass'
import Section, { type SectionMeta } from './Section'

/** How long the delete button has to be held. */
export const HOLD_MS = 2000

const GONE = ['Your XP, level and progress', 'Every claim and tracked pull request', 'Your settings and saved filters', "OpenXP's access to your GitHub (revoked)", 'Every signed-in session']

/** Delete the account: type your login, then press and hold the button while it fills (so it can't happen by accident). */
export default function DangerSection({ me, meta, n }: { me: Me; meta: SectionMeta; n: number }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState('')
  const [holding, setHolding] = useState(false)
  const timer = useRef<number | null>(null)
  const ready = confirm === me.login
  const remove = useMutation({
    mutationFn: () => deleteAccount(confirm),
    onSuccess: () => {
      queryClient.clear()
      navigate('/', { replace: true })
    },
  })

  const start = () => {
    if (!ready || remove.isPending || timer.current) return
    setHolding(true)
    timer.current = window.setTimeout(() => {
      timer.current = null
      setHolding(false)
      remove.mutate()
    }, HOLD_MS)
  }
  const stop = () => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
    setHolding(false)
  }
  useEffect(() => stop, [])

  return (
    <Section
      meta={meta}
      n={n}
      danger
      help={
        <>
          Deletes your OpenXP account and everything linked to it, <strong>straight away and for good</strong>: there's no undo and no backup. Your work on GitHub isn't touched.
          You can sign up again later, but you'd start from Level 1.
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <p className="mb-2 font-mono text-[11px] tracking-[0.14em] text-danger uppercase">What gets deleted</p>
          <ul className="space-y-1.5 text-sm">
            {GONE.map((g) => (
              <li key={g} className="flex items-center gap-2">
                <X aria-hidden className="h-4 w-4 shrink-0 text-danger" /> {g}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <label className="flex flex-col gap-1.5 text-sm">
            <span>
              Type <strong className="font-mono">{me.login}</strong> to confirm
            </span>
            <input className={cx(fieldClass, 'font-mono', ready && 'border-danger focus:border-danger')} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" spellCheck={false} />
          </label>
          <button
            type="button"
            disabled={!ready || remove.isPending}
            onPointerDown={start}
            onPointerUp={stop}
            onPointerLeave={stop}
            // Phones: a long press can turn into the browser's own gesture (menu, scroll), which cancels the
            // pointer without a pointerup. Letting go must always cancel, so stop on cancel too, and keep the
            // long-press menu and scrolling off this button.
            onPointerCancel={stop}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && (e.preventDefault(), start())}
            onKeyUp={stop}
            onBlur={stop}
            aria-describedby="hold-hint"
            className="relative mt-3 inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-lg border border-danger/50 bg-danger-soft px-4 py-2.5 text-sm font-semibold text-danger touch-none transition-colors select-none hover:border-danger disabled:cursor-not-allowed disabled:opacity-40"
          >
            {/* The fill that grows while held */}
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 bg-danger"
              style={{ width: holding ? '100%' : '0%', transition: holding ? `width ${HOLD_MS}ms linear` : 'width 200ms ease-out' }}
            />
            {/* The label twice: red on the pale background, and a white copy shown only where the fill has reached */}
            <span className="relative inline-flex items-center gap-2">
              <Trash2 aria-hidden className={cx('h-4 w-4', holding && 'animate-pulse')} />
              {remove.isPending ? 'Deleting…' : holding ? 'Keep holding…' : 'Delete my account'}
            </span>
            <span
              aria-hidden
              className="absolute inset-0 flex items-center justify-center gap-2 text-white"
              style={{ clipPath: holding ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)', transition: holding ? `clip-path ${HOLD_MS}ms linear` : 'clip-path 200ms ease-out' }}
            >
              <Trash2 className={cx('h-4 w-4', holding && 'animate-pulse')} />
              {remove.isPending ? 'Deleting…' : holding ? 'Keep holding…' : 'Delete my account'}
            </span>
          </button>
          <p id="hold-hint" className="mt-1.5 text-center text-xs text-muted">
            {ready ? 'Press and hold for 2 seconds. Let go to cancel.' : 'Type your username above first.'}
          </p>
          {remove.isError && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {(remove.error as Error).message}
            </p>
          )}
        </div>
      </div>
    </Section>
  )
}
