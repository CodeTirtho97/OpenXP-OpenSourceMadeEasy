import { ArrowDown, ArrowUp, Bug, Clock, GitMerge, Radar, Target, UserPlus, Users, Zap, type LucideProps } from 'lucide-react'
import type { ComponentType, CSSProperties } from 'react'
import type { DayReport } from '../../types/admin'
import { cx } from '../../utils/cx'
import CountUp from '../ui/CountUp'

type Tile = { key: keyof DayReport; label: string; icon: ComponentType<LucideProps>; tone: string; /** Going up is bad (errors, downtime) */ badUp?: boolean; unit?: string }

const TILES: Tile[] = [
  { key: 'activePlayers', label: 'Active players', icon: Users, tone: 'text-accent' },
  { key: 'newPlayers', label: 'New players', icon: UserPlus, tone: 'text-level' },
  { key: 'searches', label: 'Fresh searches', icon: Radar, tone: 'text-accent' },
  { key: 'claims', label: 'Issues claimed', icon: Target, tone: 'text-level' },
  { key: 'merges', label: 'Merges scored', icon: GitMerge, tone: 'text-success' },
  { key: 'xpAwarded', label: 'XP awarded', icon: Zap, tone: 'text-xp' },
  { key: 'errorCount', label: 'Errors', icon: Bug, tone: 'text-danger', badUp: true },
  { key: 'downtimeMinutes', label: 'Downtime', icon: Clock, tone: 'text-warn', badUp: true, unit: 'min' },
]

/** "+3 vs yesterday", green when it's good news and red when it's bad (errors and downtime going up). */
function Delta({ now, before, badUp }: { now: number; before: number | undefined; badUp?: boolean }) {
  if (before === undefined) return <span className="text-muted">no data for yesterday</span>
  const d = now - before
  if (d === 0) return <span className="text-muted">same as yesterday</span>
  const good = badUp ? d < 0 : d > 0
  const Icon = d > 0 ? ArrowUp : ArrowDown
  return (
    <span className={cx('inline-flex items-center gap-0.5 font-semibold', good ? 'text-success' : 'text-danger')}>
      <Icon aria-hidden className="h-3 w-3" />
      {Math.abs(d).toLocaleString()} vs yesterday
    </span>
  )
}

/** Today's numbers so far (UTC), each against yesterday's full day. */
export default function TodaySoFar({ today, yesterday }: { today: DayReport | null; yesterday: DayReport | undefined }) {
  return (
    <section aria-labelledby="today-title">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">// today | utc, so far</p>
      <h2 id="today-title" className="mt-2 text-3xl font-bold tracking-tight">
        Today <span className="text-xp">so far</span>
      </h2>
      <p className="mt-1 text-sm text-muted">Counted when you refresh. Each number is compared with yesterday's full day.</p>
      {today ? (
        <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {TILES.map((t, i) => {
            const v = Number(today[t.key] ?? 0)
            const alarming = t.badUp && v > 0
            return (
              <li
                key={t.key}
                className={cx('group animate-fade-up rounded-2xl border bg-surface p-4 transition-colors', alarming ? 'border-danger/40' : 'border-line hover:border-line-strong')}
                style={{ animationDelay: `${i * 50}ms` } as CSSProperties}
                data-testid={`today-${t.key}`}
              >
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <t.icon aria-hidden className={cx('h-3.5 w-3.5 transition-transform duration-300 group-hover:-rotate-6', t.tone)} />
                  {t.label}
                </p>
                <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums">
                  <CountUp value={v} duration={600} />
                  {t.unit && <span className="ml-1 text-sm font-normal text-muted">{t.unit}</span>}
                </p>
                <p className="mt-1 text-[11px]">
                  <Delta now={v} before={yesterday ? Number(yesterday[t.key] ?? 0) : undefined} badUp={t.badUp} />
                </p>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-6 rounded-2xl border border-dashed border-line-strong p-5 text-sm text-muted">Today's numbers need the database, which is down right now.</p>
      )}
    </section>
  )
}
