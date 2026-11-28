import { useEffect, useState, type ComponentType } from 'react'
import { Activity, Check, FileText, Flame, HeartPulse, Radar, X, type LucideProps } from 'lucide-react'
import { useAutoCycle } from '../../hooks/useAutoCycle'
import AnimatedSvg from '../ui/AnimatedSvg'
import AutoplayStatus from '../ui/AutoplayStatus'
import Reveal from '../ui/Reveal'
import { cx } from '../../utils/cx'
import { prefersMotion } from '../../utils/motion'

function HealthPreview() {
  const rows: [string, string][] = [
    ['Last commit', '2 days ago'],
    ['First maintainer reply', '~6 hours'],
    ['PRs merged', '78%'],
  ]
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs text-muted">acme/docs</span>
        <span className="rounded-md bg-success-soft px-2 py-0.5 font-mono text-xs font-bold text-success">Health: good</span>
      </div>
      <AnimatedSvg viewBox="0 0 300 60" className="w-full">
        <path
          d="M0 30 H80 L92 30 L100 8 L110 52 L120 18 L128 30 H190 L200 30 L208 12 L218 48 L226 30 H300"
          fill="none"
          strokeWidth="2.5"
          strokeLinejoin="round"
          className="stroke-success"
          strokeDasharray="420"
        >
          <animate attributeName="stroke-dashoffset" values="420;0;0" keyTimes="0;0.7;1" dur="2.4s" repeatCount="indefinite" />
        </path>
      </AnimatedSvg>
      <dl className="divide-y divide-line rounded-xl border border-line text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between px-3 py-2">
            <dt className="text-muted">{k}</dt>
            <dd className="font-mono font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="flex flex-wrap gap-3 font-mono text-xs">
        {['CONTRIBUTING', 'CoC', 'CI'].map((x) => (
          <span key={x} className="inline-flex items-center gap-1 text-success">
            <Check aria-hidden className="h-3.5 w-3.5" /> {x}
          </span>
        ))}
      </p>
    </div>
  )
}

function RadarPreview() {
  return (
    <div className="grid items-center gap-5 sm:grid-cols-[auto_1fr]">
      <div className="relative mx-auto h-44 w-44">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
          {[46, 32, 18].map((r) => (
            <circle key={r} cx="50" cy="50" r={r} fill="none" strokeWidth="0.6" className="stroke-line-strong" />
          ))}
          <line x1="50" y1="4" x2="50" y2="96" strokeWidth="0.4" className="stroke-line" />
          <line x1="4" y1="50" x2="96" y2="50" strokeWidth="0.4" className="stroke-line" />
        </svg>
        {/* Sweep */}
        <div className="absolute inset-[4%] animate-[spin_3s_linear_infinite] rounded-full" style={{ background: 'conic-gradient(from 0deg, transparent 0deg, transparent 300deg, var(--accent-soft) 340deg, var(--accent) 360deg)', opacity: 0.6 }} />
        {[
          [30, 34, 'bg-warn'],
          [66, 62, 'bg-success'],
          [58, 26, 'bg-success'],
        ].map(([l, t, c], i) => (
          <span key={i} className={cx('absolute h-2.5 w-2.5 animate-pulse rounded-full', c as string)} style={{ left: `${l}%`, top: `${t}%`, animationDelay: `${i * 0.5}s` }} />
        ))}
      </div>
      <ul className="space-y-2 text-sm">
        <li className="flex items-center gap-2">
          <Check aria-hidden className="h-4 w-4 text-success" /> Unassigned
        </li>
        <li className="flex items-center gap-2">
          <Check aria-hidden className="h-4 w-4 text-success" /> No open pull requests
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className="grid h-4 w-4 place-items-center rounded-full bg-warn text-[10px] font-bold text-white">1</span> person asked to work on it
        </li>
        <li className="flex items-center gap-2 text-muted">
          <X aria-hidden className="h-4 w-4 text-danger" /> Taken issues are flagged before you start
        </li>
      </ul>
    </div>
  )
}

function HeatmapPreview() {
  // A deterministic pattern so it looks the same every render
  const level = (w: number, d: number) => ((w * 7 + d * 3 + ((w * d) % 5)) % 9 > 5 ? ((w + d) % 3) + 1 : 0)
  const shades = ['bg-heat-0', 'bg-heat-1', 'bg-heat-2', 'bg-heat-3']
  return (
    <div className="space-y-4">
      <div className="flex gap-[3px] overflow-hidden">
        {Array.from({ length: 22 }, (_, w) => (
          <div key={w} className="flex flex-col gap-[3px]">
            {Array.from({ length: 7 }, (_, d) => (
              <span key={d} className={cx('h-3 w-3 animate-pop rounded-[3px]', shades[level(w, d)])} style={{ animationDelay: `${(w + d) * 25}ms` }} />
            ))}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          ['12', 'merged this year', 'text-accent'],
          ['3', 'week streak', 'text-xp'],
          ['4 / 5', 'weekly goal', 'text-level'],
        ].map(([n, label, tone]) => (
          <div key={label} className="rounded-xl border border-line py-3">
            <p className={cx('flex items-center justify-center gap-1 font-mono text-2xl font-bold', tone)}>
              {label === 'week streak' && <Flame aria-hidden className="h-5 w-5" />}
              {n}
            </p>
            <p className="text-xs text-muted">{label}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

const RESUME = ['## Open source', '- **acme/docs**: Fixed broken links in the setup guide (#482, merged)', '- **acme/cli**: Added a --json flag to the status command (#517, merged)', '- 12 merged pull requests across 5 projects']

function ResumePreview() {
  const animated = prefersMotion()
  const full = RESUME.join('\n')
  const [n, setN] = useState(animated ? 0 : full.length)
  useEffect(() => {
    if (!animated) return
    const id = setTimeout(() => setN((x) => (x >= full.length + 40 ? 0 : x + 4)), 24)
    return () => clearTimeout(id)
  }, [n, animated, full.length])
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-bg">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5 font-mono text-[10px] text-muted">
        <span>resume.md</span>
        <span>Markdown</span>
      </div>
      <pre className="min-h-44 p-4 font-mono text-[12px] leading-relaxed whitespace-pre-wrap">
        {full.slice(0, n)}
        <span className="ml-px inline-block h-3.5 w-1.5 animate-blink bg-accent align-middle" />
      </pre>
    </div>
  )
}

const FEATURES: { icon: ComponentType<LucideProps>; title: string; text: string; preview: ComponentType }[] = [
  { icon: HeartPulse, title: 'Repo health', text: 'Last commit, maintainer reply time and merge rate on every issue.', preview: HealthPreview },
  { icon: Radar, title: 'Competition radar', text: 'See who is assigned or already has a PR before you start.', preview: RadarPreview },
  { icon: Activity, title: 'Streaks and heatmap', text: 'Your merged PRs over the year, streaks and a weekly goal.', preview: HeatmapPreview },
  { icon: FileText, title: 'Resume export', text: 'Turn merged work into ready-made resume lines.', preview: ResumePreview },
]

const INTERVAL = 3000

/** Tabs on the left, a live mini-preview on the right. Cycles on its own; pauses while pointed at, resumes on leave. */
export default function FeatureShowcase() {
  const cycle = useAutoCycle<HTMLDivElement>(FEATURES.length, INTERVAL)
  const active = cycle.index
  const Preview = FEATURES[active].preview

  return (
    <section aria-labelledby="tools-title">
      <Reveal>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// built for developers</p>
        <h2 id="tools-title" className="mt-2 text-4xl font-bold tracking-tight">
          Signal, <span className="text-accent">not noise</span>.
        </h2>
        <p className="mt-2 max-w-xl text-muted">Everything you would check by hand before picking an issue, already done for you.</p>
      </Reveal>

      <Reveal delay={100} className="mt-10">
        <div {...cycle.bind} className="grid gap-6 lg:grid-cols-[2fr_3fr]">
        <div className="flex flex-col gap-3">
        <div role="tablist" aria-label="Features" className="flex flex-col gap-1">
          {FEATURES.map((f, i) => {
            const on = i === active
            return (
              <button
                key={f.title}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls="feature-panel"
                onClick={() => cycle.select(i)}
                className={cx(
                  'group relative flex gap-4 overflow-hidden rounded-xl border-l-2 px-4 py-3.5 text-left transition-all',
                  on ? 'border-accent bg-surface shadow-sm' : 'border-transparent hover:bg-surface/60',
                )}
              >
                <f.icon aria-hidden className={cx('mt-0.5 h-5 w-5 shrink-0 transition-colors', on ? 'text-accent' : 'text-muted group-hover:text-fg')} />
                <span>
                  <span className="block font-semibold">{f.title}</span>
                  <span className="block text-sm text-muted">{f.text}</span>
                </span>
              </button>
            )
          })}
        </div>
        <AutoplayStatus running={cycle.running} />
        </div>
        <div
          id="feature-panel"
          role="tabpanel"
          aria-label={FEATURES[active].title}
          className="relative overflow-hidden rounded-2xl border border-line bg-surface p-6 shadow-xl shadow-black/5"
        >
          <div aria-hidden className="absolute -top-20 -right-20 h-56 w-56 rounded-full bg-accent/10 blur-3xl" />
          <div key={active} className="relative animate-fade-up">
            <Preview />
          </div>
        </div>
        </div>
      </Reveal>
    </section>
  )
}
