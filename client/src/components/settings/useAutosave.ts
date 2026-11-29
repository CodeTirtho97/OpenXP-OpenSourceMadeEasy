import { useEffect, useRef, useState } from 'react'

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
