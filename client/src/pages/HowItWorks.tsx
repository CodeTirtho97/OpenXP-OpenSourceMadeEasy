import { useQuery } from '@tanstack/react-query'
import { fetchLevels } from '../api/scoring'
import ScoringHero from '../components/scoring/ScoringHero'
import ShortVersion from '../components/scoring/ShortVersion'
import AwardFlow from '../components/scoring/AwardFlow'
import PriceTag from '../components/scoring/PriceTag'
import XpModifiers from '../components/scoring/XpModifiers'
import LevelPath from '../components/scoring/LevelPath'
import Guides from '../components/scoring/Guides'

/**
 * Public "How points work" page, built up in order: merges earn XP (hero) → it's simple (short version) → how a merge is verified (award flow) → base XP (price tag) →
 * what changes the amount (power-ups and penalties) → where it leads (level path) → every detail (three guides in a modal).
 * Every number comes from the server
 * (/api/config/levels, /api/points/preview, /api/classify/preview). Sections live in components/scoring/.
 */
export default function HowItWorks() {
  const { data, error, isPending } = useQuery({ queryKey: ['levels'], queryFn: fetchLevels, staleTime: Infinity })

  return (
    <div className="space-y-24">
      <ScoringHero />
      <ShortVersion />
      <AwardFlow />

      {isPending && <p className="font-mono text-sm text-muted">Loading the scoring rules…</p>}
      {error && (
        <p role="alert" className="text-danger">
          Couldn't load the scoring rules. Is the server running?
        </p>
      )}

      {data && (
        <>
          <PriceTag config={data} />
          <XpModifiers config={data} />

          <section aria-labelledby="levels-title">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// progression</p>
            <h2 id="levels-title" className="mt-2 text-3xl font-bold tracking-tight">
              The level path
            </h2>
            <p className="mt-2 max-w-2xl text-muted">Every level opens harder issues that pay more. Here is what each one is worth.</p>
            <div className="mt-8">
              <LevelPath config={data.levels} />
            </div>
          </section>

          {/* Everything else is opt-in, one short page at a time */}
          <section id="guides" aria-labelledby="details-title" className="scroll-mt-24">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// field guides</p>
            <h2 id="details-title" className="mt-2 text-3xl font-bold tracking-tight">
              Want the details?
            </h2>
            <p className="mt-2 max-w-2xl text-muted">You don't need any of this to start. Each guide is a few short pages, for when you're curious.</p>
            <div className="mt-8">
              <Guides config={data} />
            </div>
          </section>
        </>
      )}
    </div>
  )
}
