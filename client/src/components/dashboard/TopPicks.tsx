import type { UseQueryResult } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import type { Suggestions } from '../../types/suggestions'
import SuggestionCard from './SuggestionCard'
import UsageMeter from '../plans/UsageMeter'
import SearchArt from '../explore/SearchArt'
import { buttonClass } from '../ui/buttonClass'
import Skeleton from './Skeleton'

/** The three best-matched issues for the player's level and languages, ranked 01–03. */
export default function TopPicks({ suggestions }: { suggestions: UseQueryResult<Suggestions> }) {
  const s = suggestions.data
  return (
    <section aria-labelledby="top-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// matched to your level</p>
          <h2 id="top-title" className="mt-2 text-3xl font-bold tracking-tight">
            Top 3 <span className="text-accent">for you</span>
          </h2>
          <p className="mt-1 max-w-xl text-sm text-muted">Open issues that fit your level and languages, from repos where maintainers reply. Updated after every search.</p>
        </div>
        <UsageMeter />
      </div>

      <div className="mt-6">
        {suggestions.isPending && (
          <ul className="grid gap-3 md:grid-cols-3" aria-label="Finding good matches…">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} as="li" className="h-40" />
            ))}
          </ul>
        )}
        {suggestions.isError && (
          <p role="alert" className="text-sm text-danger">
            Couldn't load suggestions.{' '}
            <button type="button" onClick={() => suggestions.refetch()} className="font-semibold underline">
              Try again
            </button>
          </p>
        )}
        {s && s.top3.length > 0 && (
          <ul className="stagger grid gap-3 md:grid-cols-3">
            {s.top3.map((i, n) => (
              <SuggestionCard key={i.id} issue={i} rank={n + 1} />
            ))}
          </ul>
        )}
        {s && s.top3.length === 0 && (
          <div className="flex flex-col items-center gap-x-10 gap-y-4 rounded-2xl border border-dashed border-line-strong px-6 py-6 text-center sm:flex-row sm:text-left">
            <SearchArt />
            <div>
              <p className="font-semibold">Your Top 3 fills in after your first search</p>
              <p className="mt-1 max-w-md text-sm text-muted">No suggestions yet. Run a search on Explore and your best matches will show up here.</p>
              <Link to="/explore" className={buttonClass('primary', 'md', 'mt-4')}>
                Explore issues
              </Link>
            </div>
          </div>
        )}
      </div>

      <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <Link to="/explore" className="group inline-flex items-center gap-1 font-semibold text-accent hover:underline">
          See all issues on Explore
          <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </Link>
        <Link to="/how-it-works" className="text-muted hover:text-accent hover:underline">
          How points work
        </Link>
      </p>
    </section>
  )
}
