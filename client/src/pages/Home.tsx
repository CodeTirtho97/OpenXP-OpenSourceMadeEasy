import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { buttonClass } from '../components/ui/buttonClass'
import GitHubMark from '../components/ui/GitHubMark'
import HeroPlayerCard from '../components/home/HeroPlayerCard'
import GameLoop from '../components/home/GameLoop'
import LevelLadder from '../components/home/LevelLadder'
import FeatureShowcase from '../components/home/FeatureShowcase'
import WhyOpenSource from '../components/home/WhyOpenSource'
import PlansTeaser from '../components/home/PlansTeaser'
import FinalCta from '../components/home/FinalCta'

/** The public landing page. Each section lives in components/home/. */
export default function Home() {
  return (
    <div className="space-y-28 pb-8 sm:space-y-36">
      {/* Hero */}
      <section className="grid items-center gap-12 overflow-x-clip pt-2 lg:grid-cols-[1.05fr_1fr] lg:overflow-x-visible">
        <div className="stagger">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted" style={{ '--i': 0 } as CSSProperties}>
            <span className="relative flex h-2 w-2">
              <span className="absolute inset-0 animate-ping rounded-full bg-success opacity-60" />
              <span className="relative h-2 w-2 rounded-full bg-success" />
            </span>
            Live GitHub issues, sorted by your level
          </p>
          <h1 className="mt-6 text-5xl leading-[1.05] font-bold tracking-tight sm:text-6xl" style={{ '--i': 1 } as CSSProperties}>
            Level up in <span className="block text-accent">open-source</span> <span className="block text-accent">contributions<span className="text-fg">.</span></span>
          </h1>
          <p className="mt-3 font-mono text-sm text-level" style={{ '--i': 2 } as CSSProperties}>
            Open Source. Made Fun.
          </p>
          <p className="mt-5 max-w-xl text-lg text-muted" style={{ '--i': 3 } as CSSProperties}>
            Find open-source issues that fit your level, get your pull requests merged, earn XP and unlock the next level. Built for developers making their first real contributions.
          </p>
          <div className="mt-8 flex flex-wrap gap-3" style={{ '--i': 4 } as CSSProperties}>
            <Link to="/login" className={buttonClass('primary', 'lg')}>
              <GitHubMark className="h-4 w-4" />
              Start with GitHub
            </Link>
            <Link to="/how-it-works" className={buttonClass('secondary', 'lg', 'group')}>
              See how points work
              <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <p className="mt-5 flex items-center gap-2 text-xs text-muted" style={{ '--i': 5 } as CSSProperties}>
            <ShieldCheck aria-hidden className="h-4 w-4 text-success" />
            Read-only GitHub access. OpenXP never posts, stars or comments for you.
          </p>
        </div>
        <HeroPlayerCard />
      </section>

      <GameLoop />
      <LevelLadder />
      <FeatureShowcase />
      <WhyOpenSource />
      <PlansTeaser />
      <FinalCta />
    </div>
  )
}
