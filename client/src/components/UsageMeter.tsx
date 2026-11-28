import { Infinity as InfinityIcon, Radar } from 'lucide-react'
import { usePlan } from '../hooks/useMe'

/** "7 of 10 fresh searches left today" (or "Unlimited searches"). */
export default function UsageMeter({ compact = false }: { compact?: boolean }) {
  const { data } = usePlan()
  if (!data) return null
  const limit = data.limits.freshFetchesPerDay
  if (limit === null)
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted">
        <InfinityIcon aria-hidden className="h-3.5 w-3.5 text-accent" />
        <span>Unlimited searches</span>
      </span>
    )

  const left = Math.max(0, limit - data.usage.freshFetches)
  return (
    <span className="inline-flex items-center gap-2 font-mono text-xs text-muted" title="Fresh GitHub searches reset at 00:00 UTC">
      {!compact && (
        <span className="flex items-center gap-[3px]" aria-hidden>
          <Radar className={`mr-1 h-3.5 w-3.5 ${left === 0 ? 'text-danger' : 'text-accent'}`} />
          {/* One pip per search, like an ammo counter */}
          {Array.from({ length: Math.min(limit, 10) }, (_, i) => (
            <span key={i} className={`h-2.5 w-1 rounded-sm ${i < Math.round((left / limit) * Math.min(limit, 10)) ? (left <= 2 ? 'bg-warn' : 'bg-accent') : 'bg-line-strong/60'}`} />
          ))}
        </span>
      )}
      <span>
        {left} of {limit} fresh searches left today
      </span>
    </span>
  )
}
