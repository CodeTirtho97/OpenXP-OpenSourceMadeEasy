import { TIERS, TIER_LABEL, type LevelsResponse } from '../types/scoring'
import TierBadge from './TierBadge'

export default function LevelsTable({ config }: { config: LevelsResponse['levels'] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Levels, the points needed to reach them, and points per task difficulty</caption>
        <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <tr>
            <th scope="col" className="px-4 py-3">Level</th>
            <th scope="col" className="px-4 py-3">Reach at</th>
            {TIERS.map((t) => (
              <th key={t} scope="col" className="px-4 py-3">{TIER_LABEL[t]} task</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {config.levels.map((l) => (
            <tr key={l.level} className="align-top">
              <th scope="row" className="px-4 py-3 font-semibold">
                <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs text-white">{l.level}</span>
                {l.name}
                <details className="mt-1 text-xs font-normal text-slate-500 dark:text-slate-400">
                  <summary className="cursor-pointer select-none">Example tasks</summary>
                  <ul className="mt-1 space-y-1">
                    {TIERS.map((t) => (
                      <li key={t} className="flex items-start gap-2">
                        <TierBadge tier={t} />
                        <span>{config.taskExamples[String(l.level)]?.[t]}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              </th>
              <td className="px-4 py-3 tabular-nums">{l.minPoints.toLocaleString()} XP</td>
              {TIERS.map((t) => (
                <td key={t} className="px-4 py-3 tabular-nums">{l.points[t]} XP</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
