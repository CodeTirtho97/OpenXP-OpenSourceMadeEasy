import { Pause, Play } from 'lucide-react'

/** A quiet "▶ autoplaying" / "⏸ paused" hint for auto-advancing sections (pair with hooks/useAutoCycle). */
export default function AutoplayStatus({ running }: { running: boolean }) {
  return (
    <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted/70" aria-hidden>
      {running ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
      {running ? 'autoplaying' : 'paused'}
    </p>
  )
}
