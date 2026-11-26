import { useQuery } from '@tanstack/react-query'
import { fetchLevels } from '../api/scoring'
import LevelsTable from '../components/LevelsTable'
import PointsCalculator from '../components/PointsCalculator'
import type { ScoringConfig } from '../types/scoring'

function starRange(m: ScoringConfig['repoMultipliers'][number], index: number, all: ScoringConfig['repoMultipliers']): string {
  const lower = index === 0 ? 0 : all[index - 1].maxStarsExclusive!
  if (m.maxStarsExclusive === null) return `${lower.toLocaleString()}★ and up`
  return index === 0 ? `under ${m.maxStarsExclusive.toLocaleString()}★` : `${lower.toLocaleString()}–${(m.maxStarsExclusive - 1).toLocaleString()}★`
}

export default function HowItWorks() {
  const { data, error, isPending } = useQuery({ queryKey: ['levels-config'], queryFn: fetchLevels })

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">How points work</h1>
        <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">
          You earn XP <strong>only when a pull request is merged</strong>. Opening a PR, or having one closed, never costs or
          earns anything. Every number on this page comes from the live configuration.
        </p>
      </header>

      {isPending && <p>Loading…</p>}
      {error && <p role="alert" className="text-rose-600">Couldn't load the scoring rules. Is the server running?</p>}

      {data && (
        <>
          <section className="space-y-3">
            <h2 className="text-xl font-bold">Levels</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Tasks are ranked by level and difficulty. Harder tasks and higher levels are worth more XP.
            </p>
            <LevelsTable config={data.levels} />
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold">How a merged PR is scored</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
              <li>
                <strong>Base points</strong> come from the task's level and difficulty (the table above).
              </li>
              <li>
                <strong>Repo size multiplier:</strong>{' '}
                {data.scoring.repoMultipliers.map((m, i, all) => (
                  <span key={i}>
                    {i > 0 && ', '}
                    {starRange(m, i, all)} ×{m.multiplier}
                  </span>
                ))}
                .
              </li>
              <li>
                <strong>Below your level:</strong> tasks under your current level earn ×{data.scoring.belowLevelFactor}.
              </li>
              <li>
                <strong>First PR to a new organisation:</strong> +{data.scoring.bonusFirstPrInNewOrg} XP.
              </li>
              <li>
                <strong>Second merged PR in the same repo:</strong> a bonus equal to the task's base points (not for docs-only PRs).
              </li>
              <li>
                <strong>Docs-only PRs</strong> stop earning XP once you pass Level {data.scoring.docsOnlyMaxUserLevel}.
              </li>
              <li>
                <strong>Easy tasks</strong> stop earning XP after {data.scoring.maxEasyPerRepoPerLevel} PRs in the same repo at your level.
              </li>
              <li>
                <strong>Practice repo</strong> (first-contributions): {data.scoring.practiceRepoPoints} XP, once.
              </li>
            </ul>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              The task's level and points are locked when you claim it, so they never change if the issue is reclassified later.
            </p>
          </section>

          <PointsCalculator config={data} />
        </>
      )}
    </div>
  )
}
