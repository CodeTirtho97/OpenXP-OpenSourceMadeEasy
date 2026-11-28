import { useState } from 'react'
import { BookOpen, CircleCheck, Hand, MousePointerClick, RefreshCw, ScanSearch, ShieldCheck } from 'lucide-react'
import GuideModal, { type GuidePage } from '../ui/GuideModal'
import { STEPS, STEP_INFO } from './stages'

const PAGES: GuidePage[] = [
  {
    title: 'Every claim is a branch',
    body: (
      <>
        <p>When you claim an issue it becomes a branch with five steps. Reach the merge to win its XP.</p>
        <ol className="mt-4 space-y-2.5">
          {STEPS.map((s, i) => (
            <li key={s.id} className="flex gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-accent text-accent">
                <s.icon aria-hidden className="h-3.5 w-3.5" />
              </span>
              <span>
                <span className="font-semibold">
                  {i + 1}. {s.label}
                </span>
                <span className="block text-sm text-muted">{STEP_INFO[s.id].means}</span>
              </span>
            </li>
          ))}
        </ol>
      </>
    ),
  },
  {
    title: 'How steps are proved',
    body: (
      <>
        <p>We read the issue and your PR on GitHub. We never post anything for you.</p>
        <ul className="mt-4 space-y-3 text-sm">
          {STEPS.slice(1).map((s) => (
            <li key={s.id} className="flex gap-2">
              <CircleCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>
                <span className="font-semibold">{s.label}:</span> <span className="text-muted">{STEP_INFO[s.id].checked}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-line p-3 text-sm">
            <p className="flex items-center gap-1.5 font-semibold">
              <ScanSearch aria-hidden className="h-4 w-4 text-accent" /> Check now
            </p>
            <p className="mt-1 text-muted">On a step. Looks for proof of that step right away, e.g. just after you comment. Free, adds no XP. Also runs by itself when you open the Tracker.</p>
          </div>
          <div className="rounded-xl border border-line p-3 text-sm">
            <p className="flex items-center gap-1.5 font-semibold">
              <RefreshCw aria-hidden className="h-4 w-4 text-accent" /> Sync now
            </p>
            <p className="mt-1 text-muted">At the top. Fetches all your PRs, moves every race along and adds XP for merges. Uses one of your daily syncs.</p>
          </div>
        </div>
      </>
    ),
  },
  {
    title: 'Tapping a step',
    body: (
      <>
        <p className="flex gap-2">
          <MousePointerClick aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          Tapping a step shows a small bubble under it. It never moves your claim by itself.
        </p>
        <p className="mt-3 text-sm text-muted">The bubble says where the step stands, links the proof we found, and gives one action. <strong className="text-fg">Details</strong> has the tips, the numbers and the full history.</p>
        <p className="mt-4 flex gap-2">
          <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <span>
            <span className="font-semibold">Check now</span> <span className="text-muted">looks again right away, for example just after you comment.</span>
          </span>
        </p>
        <p className="mt-3 flex gap-2">
          <Hand aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          <span>
            <span className="font-semibold">Mark it yourself</span>{' '}
            <span className="text-muted">(in Details) is only for things GitHub can't see, like a yes on Discord. You confirm first, and it shows as "Marked by you".</span>
          </span>
        </p>
      </>
    ),
  },
]

/** The Tracker's "How it works" guide: the steps, how each is proved, and what tapping does. */
export default function TrackerGuide({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(0)
  return <GuideModal title="How the Tracker works" icon={BookOpen} tone="text-accent" pages={PAGES} page={page} onPage={setPage} onClose={onClose} />
}
