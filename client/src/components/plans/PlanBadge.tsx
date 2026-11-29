import { Crown, ShieldCheck } from 'lucide-react'
import type { PlanName } from '../../types/user'

const STYLE: Record<PlanName, string> = {
  free: 'border-line-strong text-muted',
  pro: 'border-xp/50 bg-xp-soft text-xp',
  admin: 'border-level/50 bg-level-soft text-level',
}
const LABEL: Record<PlanName, string> = { free: 'Free', pro: 'Pro', admin: 'Admin' }

/** A small FREE / PRO / ADMIN tag. */
export default function PlanBadge({ plan }: { plan: PlanName }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-px font-mono text-[10px] font-bold uppercase tracking-wider ${STYLE[plan]}`}>
      {plan === 'pro' && <Crown aria-hidden className="h-3 w-3" />}
      {plan === 'admin' && <ShieldCheck aria-hidden className="h-3 w-3" />}
      {LABEL[plan]}
    </span>
  )
}
