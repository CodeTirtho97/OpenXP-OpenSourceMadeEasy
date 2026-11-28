import { retryUnlessClientError } from '../../api/client'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowRight, Crown, Scale, Sparkles } from 'lucide-react'
import { fetchPlans } from '../../api/scoring'
import Reveal from '../ui/Reveal'

const show = (n: number | null | undefined) => (n === null ? '∞' : n === 0 ? '—' : (n ?? '…'))

/** Free vs Pro in three numbers, with a link to the full comparison. */
export default function PlansTeaser() {
  const { data } = useQuery({ queryKey: ['plans-config'], queryFn: fetchPlans, staleTime: Infinity, retry: retryUnlessClientError })
  const free = data?.free
  const pro = data?.pro
  const rows: [string, number | null | undefined, number | null | undefined][] = [
    ['Fresh searches a day', free?.freshFetchesPerDay, pro?.freshFetchesPerDay],
    ['Issues in progress', free?.maxActiveClaims, pro?.maxActiveClaims],
    ['Saved filter presets', free?.maxSavedPresets, pro?.maxSavedPresets],
  ]

  return (
    <section aria-labelledby="plans-teaser-title">
      <Reveal className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// plans</p>
          <h2 id="plans-teaser-title" className="mt-2 text-4xl font-bold tracking-tight">
            Free to start. <span className="text-xp">Pro</span> for daily players.
          </h2>
          <p className="mt-3 max-w-md text-muted">Everything you need to land your first merges is free. Pro raises the limits for people who contribute every day.</p>
          <p className="mt-4 inline-flex items-center gap-2 text-sm">
            <Scale aria-hidden className="h-4 w-4 text-accent" /> Same XP rules on every plan. No pay-to-win.
          </p>
          <div className="mt-6">
            <Link to="/plans" className="group inline-flex items-center gap-1.5 font-semibold text-accent">
              Compare plans
              <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="grid grid-cols-[1.4fr_1fr_1fr] border-b border-line text-sm font-semibold">
            <span className="px-5 py-3" />
            <span className="flex items-center gap-1.5 px-4 py-3">
              <Sparkles aria-hidden className="h-4 w-4 text-accent" /> Free
            </span>
            <span className="flex items-center gap-1.5 bg-xp-soft px-4 py-3 text-xp">
              <Crown aria-hidden className="h-4 w-4" /> Pro
              <span className="rounded border border-xp/50 px-1 font-mono text-[9px] tracking-wider uppercase">Beta</span>
            </span>
          </div>
          {rows.map(([label, f, p]) => (
            <div key={label} className="grid grid-cols-[1.4fr_1fr_1fr] border-b border-line text-sm last:border-b-0">
              <span className="px-5 py-3 text-muted">{label}</span>
              <span className="px-4 py-3 font-mono font-bold">{show(f)}</span>
              <span className="bg-xp-soft px-4 py-3 font-mono font-bold text-xp">{show(p)}</span>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
