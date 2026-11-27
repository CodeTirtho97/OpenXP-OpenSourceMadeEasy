import { usePlan } from '../hooks/useMe'

/** "7 of 10 fresh searches left today" (or "Unlimited searches"). */
export default function UsageMeter({ compact = false }: { compact?: boolean }) {
  const { data } = usePlan()
  if (!data) return null
  const limit = data.limits.freshFetchesPerDay
  if (limit === null) return <span className="text-xs text-slate-500 dark:text-slate-400">Unlimited searches</span>

  const left = Math.max(0, limit - data.usage.freshFetches)
  const pct = Math.round((left / limit) * 100)
  return (
    <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400" title="Fresh GitHub searches reset at 00:00 UTC">
      {!compact && (
        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden>
          <span className={`block h-full ${left === 0 ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
        </span>
      )}
      <span>
        {left} of {limit} fresh searches left today
      </span>
    </span>
  )
}
