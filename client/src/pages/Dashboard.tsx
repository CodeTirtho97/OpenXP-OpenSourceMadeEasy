import { useEffect, useState, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowRight, Check, Compass, GitMerge, Lightbulb, Lock, Route, Star, Target, Trophy, Zap } from 'lucide-react'
import { fetchSuggestions } from '../api/suggestions'
import SuggestionCard from '../components/SuggestionCard'
import UsageMeter from '../components/UsageMeter'
import { GsocMeterCard, HeatmapCard } from '../components/ProgressWidgets'
import Welcome from '../components/Welcome'
import Card, { Eyebrow } from '../components/ui/Card'
import CountUp from '../components/ui/CountUp'
import LevelBadge from '../components/ui/LevelBadge'
import ProgressBar from '../components/ui/ProgressBar'
import { buttonClass } from '../components/ui/buttonClass'
import { useMe } from '../hooks/useMe'
import type { Suggestions } from '../types/suggestions'

/** Stagger index for the entrance animation (see .stagger in index.css) */
const at = (i: number) => ({ '--i': i }) as CSSProperties

function StarterPath({ path }: { path: NonNullable<Suggestions['starterPath']> }) {
  return (
    <Card aria-labelledby="starter-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="starter-title" className="flex items-center gap-2 text-lg font-bold">
          <Route aria-hidden className="h-5 w-5 text-accent" />
          Your starter path
        </h2>
        <span className="rounded-md bg-xp-soft px-2 py-0.5 font-mono text-xs font-bold text-xp">Main quest</span>
      </div>
      <p className="mt-1 text-sm text-muted">{path.pointsToGo} XP to Level 2. Start here:</p>

      {/* Quest line: nodes joined by a track */}
      <ol className="relative mt-4 space-y-3 before:absolute before:top-3 before:bottom-3 before:left-[11px] before:w-0.5 before:bg-line">
        {path.steps.map((s, i) => (
          <li key={s.id} className="relative flex items-start gap-3 text-sm">
            <span
              aria-hidden
              className={`relative z-10 mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-xs font-bold ${
                s.done ? 'bg-success text-white' : 'border-2 border-line-strong bg-surface text-muted'
              }`}
            >
              {s.done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className={s.done ? 'pt-0.5 text-muted line-through' : 'pt-0.5'}>
              {s.url && !s.done ? (
                <a href={s.url} target="_blank" rel="noreferrer" className="font-medium hover:text-accent hover:underline">
                  {s.title}
                </a>
              ) : (
                s.title
              )}
              <span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span>
            </span>
          </li>
        ))}
      </ol>

      <h3 className="mt-6 text-sm font-semibold">Beginner-friendly repos</h3>
      <ul className="mt-2 grid gap-2 sm:grid-cols-3">
        {path.repos.map((r) => (
          <li key={r.fullName} className="rounded-xl border border-line bg-surface-2/50 p-3 text-sm transition-colors hover:border-accent">
            <a href={r.url} target="_blank" rel="noreferrer" className="font-mono text-xs font-semibold hover:text-accent">
              {r.fullName}
            </a>
            {r.practice && <span className="ml-1.5 rounded-md bg-level-soft px-1.5 py-px text-[10px] font-semibold text-level">practice</span>}
            <p className="mt-1 text-xs text-muted">{r.note ?? r.description}</p>
            {r.stars !== null && (
              <p className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-muted">
                <Star aria-hidden className="h-3 w-3" />
                {r.stars.toLocaleString()}
              </p>
            )}
          </li>
        ))}
      </ul>

      {path.starterIssues.length > 0 && (
        <>
          <h3 className="mt-6 text-sm font-semibold">Easy issues in these repos</h3>
          <ul className="mt-2 grid gap-3 md:grid-cols-3">
            {path.starterIssues.map((i) => (
              <SuggestionCard key={i.id} issue={i} />
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}

/** Circular weekly-goal meter that sweeps in on mount. */
function GoalRing({ pct }: { pct: number }) {
  const r = 34
  const c = 2 * Math.PI * r
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(pct))
    return () => cancelAnimationFrame(id)
  }, [pct])
  return (
    <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" role="progressbar" aria-label="Weekly goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" className="stroke-surface-2" />
      <circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        strokeWidth="8"
        strokeLinecap="round"
        className={pct >= 100 ? 'stroke-success' : 'stroke-accent'}
        strokeDasharray={c}
        strokeDashoffset={c * (1 - shown / 100)}
        style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(0.2, 0.8, 0.2, 1)' }}
      />
    </svg>
  )
}

export default function Dashboard() {
  const { me } = useMe()
  const suggestions = useQuery({ queryKey: ['suggestions'], queryFn: fetchSuggestions, staleTime: 60_000 })
  if (!me) return null
  const p = me.progress
  const s = suggestions.data
  const weekly = s?.weekly
  const weeklyPct = weekly && weekly.goal > 0 ? Math.min(100, Math.round((weekly.mergedThisWeek / weekly.goal) * 100)) : 0

  return (
    <div className="stagger space-y-6">
      <div style={at(0)}>
        <Eyebrow>// player one</Eyebrow>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Welcome, {me.login}!</h1>
      </div>
      <div style={at(1)}>
        <Welcome me={me} />
      </div>

      <div className="grid gap-4 md:grid-cols-3" style={at(2)}>
        {/* Level hero */}
        <section
          aria-labelledby="level-title"
          className="relative overflow-hidden rounded-2xl border border-line bg-surface p-6 md:col-span-2"
          style={{ backgroundImage: 'radial-gradient(circle at 12% 15%, var(--level-soft), transparent 55%), radial-gradient(circle at 95% 100%, var(--accent-soft), transparent 55%)' }}
        >
          <span aria-hidden className="hero-sheen pointer-events-none absolute inset-0" />
          <div className="relative flex items-center gap-5">
            <LevelBadge level={p.level} size="lg" glow className="animate-float" />
            <div className="min-w-0 flex-1">
              <Eyebrow>Your level</Eyebrow>
              <h2 id="level-title" className="mt-0.5 text-2xl font-bold">
                L{p.level} {p.name}
              </h2>
              <p className="mt-1 flex items-baseline gap-1.5 text-muted">
                <Zap aria-hidden className="h-5 w-5 self-center fill-xp text-xp" />
                <span className="font-mono text-4xl font-bold text-xp tabular-nums">
                  <CountUp value={me.totalPoints} />
                </span>
                <span className="font-mono text-sm">XP</span>
              </p>
            </div>
            {p.nextLevel && (
              <div className="hidden flex-col items-center gap-1 sm:flex" title={`Unlocks at L${p.nextLevel}`}>
                <span className="relative">
                  <LevelBadge level={p.nextLevel} size="md" locked />
                  <Lock aria-hidden className="absolute -right-1 -bottom-1 h-4 w-4 rounded-full bg-surface p-0.5 text-muted" />
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted">Next</span>
              </div>
            )}
          </div>
          <div className="relative mt-5">
            <ProgressBar value={p.percent} label="Progress to the next level" tone="level" size="lg" shimmer />
            <div className="mt-2 flex items-center justify-between gap-2 text-sm">
              <p className="text-muted">{p.nextLevel ? `${p.pointsNeeded} XP to L${p.nextLevel} ${p.nextName}` : 'Top level reached. Legend!'}</p>
              <span className="font-mono text-xs text-level">{p.percent}%</span>
            </div>
          </div>
        </section>

        {/* Weekly goal */}
        <Card aria-labelledby="weekly-title" className="flex flex-col">
          <h2 id="weekly-title" className="flex items-center gap-2 font-bold">
            <Target aria-hidden className="h-4 w-4 text-accent" />
            This week
          </h2>
          {weekly ? (
            <div className="mt-3 flex flex-1 items-center gap-4">
              <div className="relative grid place-items-center">
                <GoalRing pct={weeklyPct} />
                {weekly.goal > 0 && weekly.mergedThisWeek >= weekly.goal && <Trophy aria-hidden className="absolute h-6 w-6 animate-pop text-xp" />}
              </div>
              <div>
                <p className="font-mono text-3xl font-bold tabular-nums" data-testid="weekly">
                  {weekly.mergedThisWeek} / {weekly.goal}
                </p>
                <p className="text-sm text-muted">merged PRs (goal set in Settings)</p>
                {weekly.goal > 0 && weekly.mergedThisWeek >= weekly.goal && <p className="mt-1 text-sm font-semibold text-success">Goal reached. Nice!</p>}
              </div>
            </div>
          ) : (
            <p className="mt-2 font-mono text-sm text-muted">Loading…</p>
          )}
        </Card>
      </div>

      {s?.starterPath && (
        <div style={at(3)}>
          <StarterPath path={s.starterPath} />
        </div>
      )}

      {s?.nextUp && (
        <Card aria-labelledby="next-title" style={at(3)}>
          <h2 id="next-title" className="flex items-center gap-2 text-lg font-bold">
            <GitMerge aria-hidden className="h-5 w-5 text-success" />
            Next up in {s.nextUp.basedOn.repoFullName}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Your PR{' '}
            <a href={s.nextUp.basedOn.prUrl} target="_blank" rel="noreferrer" className="font-mono text-accent hover:underline">
              #{s.nextUp.basedOn.prNumber}
            </a>{' '}
            was merged. A second PR in the same repo earns a bonus.
          </p>
          {s.nextUp.issue ? (
            <ul className="mt-3 max-w-md">
              <SuggestionCard issue={s.nextUp.issue} />
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">No open issue there fits you right now. Check back after the next search refresh.</p>
          )}
        </Card>
      )}

      <section aria-labelledby="top-title" className="space-y-3" style={at(4)}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <Eyebrow>// matched to your level</Eyebrow>
            <h2 id="top-title" className="text-xl font-bold">
              Top 3 for you
            </h2>
          </div>
          <UsageMeter />
        </div>
        {suggestions.isPending && (
          <ul className="grid gap-3 md:grid-cols-3" aria-label="Finding good matches…">
            {[0, 1, 2].map((i) => (
              <li key={i} className="h-36 animate-pulse rounded-2xl border border-line bg-surface" />
            ))}
          </ul>
        )}
        {suggestions.isError && (
          <p role="alert" className="text-sm text-danger">
            Couldn't load suggestions.
          </p>
        )}
        {s && s.top3.length > 0 && (
          <ul className="grid gap-3 md:grid-cols-3">
            {s.top3.map((i) => (
              <SuggestionCard key={i.id} issue={i} />
            ))}
          </ul>
        )}
        {s && s.top3.length === 0 && (
          <Card className="flex flex-col items-center py-10 text-center">
            <Compass aria-hidden className="h-10 w-10 animate-float text-accent" />
            <p className="mt-3 max-w-sm text-sm text-muted">No suggestions yet. Run a search on Explore and your best matches will show up here.</p>
            <Link to="/explore" className={buttonClass('primary', 'md', 'mt-4')}>
              Explore issues
            </Link>
          </Card>
        )}
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <Link to="/explore" className="group inline-flex items-center gap-1 font-semibold text-accent hover:underline">
            See all issues on Explore
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <Link to="/how-it-works" className="text-muted hover:text-accent hover:underline">
            How points work
          </Link>
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-3" style={at(5)}>
        <div className="md:col-span-2">
          <HeatmapCard />
        </div>
        <GsocMeterCard />
      </div>

      {me.preferredLangs.length === 0 && (
        <p className="flex items-center gap-2 rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm" style={at(6)}>
          <Lightbulb aria-hidden className="h-4 w-4 shrink-0 text-warn" />
          <span>
            Tip: pick your languages in{' '}
            <Link to="/settings" className="font-semibold text-warn underline">
              Settings
            </Link>{' '}
            so suggestions fit you.
          </span>
        </p>
      )}
    </div>
  )
}
