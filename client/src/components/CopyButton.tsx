import { useState } from 'react'

/** Copies text to the clipboard (the app never posts anything to GitHub itself). */
export default function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed') // e.g. clipboard blocked: the text is still visible to copy by hand
    }
    setTimeout(() => setState('idle'), 2000)
  }

  return (
    <button type="button" onClick={copy} className="rounded-md border border-line-strong px-2.5 py-1 text-xs text-muted transition-colors hover:border-accent hover:text-accent" aria-live="polite">
      {state === 'copied' ? 'Copied ✓' : state === 'failed' ? 'Select and copy it by hand' : label}
    </button>
  )
}
