import { useEffect, useRef, useState } from 'react'
import { Check, CloudOff, Loader2, RotateCcw } from 'lucide-react'
import { cx } from '../../utils/cx'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

/**
 * Saves `value` a moment after it stops changing (no Save button to forget). The first render never saves,
 * and a value equal to the last saved one is skipped. Returns the status, for a small "Saving… / Saved" marker.
 */
export function useAutosave<T>(value: T, save: (v: T) => Promise<unknown>, { delay = 600, key = JSON.stringify } = {} as { delay?: number; key?: (v: T) => string }) {
  const [status, setStatus] = useState<SaveStatus>('idle')
  const saved = useRef(key(value))
  const latest = useRef(save)
  latest.current = save
  const current = key(value)

  const run = (v: T, k: string) => {
    setStatus('saving')
    latest
      .current(v)
      .then(() => {
        saved.current = k
        setStatus('saved')
      })
      .catch(() => setStatus('error'))
  }

  useEffect(() => {
    if (current === saved.current) return
    const id = setTimeout(() => run(value, current), delay)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, delay])

  return { status, retry: () => run(value, current) }
}

/** "Saving…", then "Saved" with a tick that pops; on failure, "Couldn't save" with a retry. */
export function SaveState({ status, retry, local = false }: { status: SaveStatus; retry?: () => void; local?: boolean }) {
  if (status === 'idle') return <span className="font-mono text-[11px] text-muted/70">{local ? 'Saved on this device' : 'Saves on its own'}</span>
  if (status === 'saving')
    return (
      <span role="status" className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted">
        <Loader2 aria-hidden className="h-3 w-3 animate-spin" /> Saving…
      </span>
    )
  if (status === 'saved')
    return (
      <span role="status" className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-success">
        <span className="grid h-4 w-4 animate-pop place-items-center rounded-full bg-success text-bg">
          <Check aria-hidden className="h-2.5 w-2.5" strokeWidth={3} />
        </span>
        {local ? 'Saved on this device' : 'Saved'}
      </span>
    )
  return (
    <span role="alert" className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-danger">
      <CloudOff aria-hidden className="h-3.5 w-3.5" /> Couldn't save
      {retry && (
        <button type="button" onClick={retry} className={cx('inline-flex items-center gap-1 rounded-md border border-danger/40 px-1.5 py-px hover:bg-danger-soft')}>
          <RotateCcw aria-hidden className="h-3 w-3" /> Retry
        </button>
      )}
    </span>
  )
}
