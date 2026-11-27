import type { PlanName } from '../types/user'

const STYLE: Record<PlanName, string> = {
  free: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  pro: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  admin: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300',
}
const LABEL: Record<PlanName, string> = { free: 'Free', pro: 'Pro', admin: 'Admin' }

export default function PlanBadge({ plan }: { plan: PlanName }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STYLE[plan]}`}>{LABEL[plan]}</span>
}
