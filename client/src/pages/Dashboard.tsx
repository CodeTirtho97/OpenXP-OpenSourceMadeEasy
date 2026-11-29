import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Languages } from 'lucide-react'
import { fetchProgress, fetchPrs } from '../api/prs'
import { fetchSuggestions } from '../api/suggestions'
import DashboardHero from '../components/dashboard/DashboardHero'
import NextMove from '../components/dashboard/NextMove'
import RecentMerges from '../components/dashboard/RecentMerges'
import TopPicks from '../components/dashboard/TopPicks'
import WeekGoal from '../components/dashboard/WeekGoal'
import { GsocMeterCard, HeatmapCard } from '../components/dashboard/ProgressWidgets'
import Welcome from '../components/dashboard/Welcome'
import Reveal from '../components/ui/Reveal'
import { useDashboardLive } from '../hooks/useDashboardLive'
import { useMe } from '../hooks/useMe'
import { useVisit } from '../hooks/useVisit'
import type { Me } from '../types/user'

/** Pick your languages: the one setting that changes every suggestion. */
function LanguagesTip() {
  return (
    <p className="group flex animate-fade-up items-center gap-4 rounded-2xl border border-warn/40 bg-warn-soft/60 p-3 pr-4 text-sm">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-warn-soft text-warn ring-1 ring-warn/30 transition-colors duration-200 group-hover:bg-warn group-hover:text-bg">
        <Languages aria-hidden className="h-4.5 w-4.5" />
      </span>
      <span>
        <span className="block font-semibold">Your matches are guessing your stack.</span>
        <span className="text-muted">
          Tip: pick your languages in{' '}
          <Link to="/settings" className="font-semibold text-warn underline underline-offset-2">
            Settings
          </Link>{' '}
          so suggestions fit you.
        </span>
      </span>
    </p>
  )
}

/**
 * The player's home base: a culmination of everything that matters right now.
 * Hero (level, XP, player card, what changed) → this week → tutorial → next move → Top 3 → merge log → long-term stats.
 * Live: polls while open, refreshes after any change on other pages or tabs (utils/liveSync), and waits for the sign-in sync.
 */
function DashboardView({ me }: { me: Me }) {
  const { syncing, interval } = useDashboardLive(me)
  const suggestions = useQuery({ queryKey: ['suggestions'], queryFn: fetchSuggestions, staleTime: 60_000, refetchInterval: interval })
  const prs = useQuery({ queryKey: ['prs'], queryFn: fetchPrs, staleTime: 30_000, refetchInterval: interval })
  const progress = useQuery({ queryKey: ['progress'], queryFn: fetchProgress, staleTime: 60_000, refetchInterval: interval })

  const merged = prs.data ? prs.data.prs.filter((p) => p.state === 'MERGED') : null
  const visit = useVisit(me, merged ? merged.length : null)
  const stats = {
    merged: merged ? merged.length : null,
    repos: merged ? new Set(merged.map((p) => p.repoFullName.toLowerCase())).size : null,
    weekStreak: progress.data?.weekStreak ?? null,
  }
  const s = suggestions.data
  const hasNextMove = Boolean(s?.starterPath || s?.nextUp)
  // The tutorial's first step already asks for languages: the tip only shows once the tutorial is gone
  const tutorialShown = Boolean(me.onboarding && !me.onboarding.done && !me.onboarding.dismissed)

  return (
    <div className="flex flex-col gap-[clamp(3rem,6vw,5rem)]">
      <DashboardHero me={me} visit={visit} stats={stats} syncing={syncing} />

      <div className="space-y-5">
        {me.preferredLangs.length === 0 && !tutorialShown && <LanguagesTip />}
        <Welcome me={me} />
        <div className="animate-fade-up" style={{ animationDelay: '350ms' }}>
          <WeekGoal weekly={s?.weekly} heatmap={progress.data?.heatmap} />
        </div>
      </div>

      {hasNextMove && (
        <Reveal early>
          <NextMove suggestions={s} xp={me.totalPoints} />
        </Reveal>
      )}

      <Reveal early>
        <TopPicks suggestions={suggestions} />
      </Reveal>

      <Reveal early>
        <RecentMerges prs={prs} newSince={visit.baseline?.at ?? null} syncing={syncing} />
      </Reveal>

      <Reveal early>
        <section aria-labelledby="stats-title">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// season stats | last 12 months</p>
          <h2 id="stats-title" className="mt-2 text-3xl font-bold tracking-tight">
            Your year in <span className="text-level">open source</span>
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <HeatmapCard refetchInterval={interval} />
            </div>
            <GsocMeterCard />
          </div>
        </section>
      </Reveal>
    </div>
  )
}

/** The signed-in home: level, this week's goal, picks, progress and recent merges. */
export default function Dashboard() {
  const { me } = useMe()
  if (!me) return null
  return <DashboardView me={me} />
}
