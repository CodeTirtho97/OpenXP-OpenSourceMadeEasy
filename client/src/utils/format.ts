/** "today", "3 days ago", "2 months ago". */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'unknown'
  const hours = (now - new Date(iso).getTime()) / 3_600_000
  if (hours < 1) return 'just now'
  if (hours < 24) return `${Math.floor(hours)}h ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return '1 day ago'
  if (days < 30) return `${days} days ago`
  const months = Math.floor(days / 30)
  return months === 1 ? '1 month ago' : `${months} months ago`
}

/** "~3 hours", "~2 days". */
export function duration(hours: number): string {
  if (hours < 1) return 'under an hour'
  if (hours < 36) return `~${Math.round(hours)}h`
  return `~${Math.round(hours / 24)} days`
}

/** "1 issue" / "3 issues". */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
