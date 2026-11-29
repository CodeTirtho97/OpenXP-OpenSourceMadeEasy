const DAY_MS = 86_400_000

/** The seven UTC dates of this week, Monday first (from the server's week start when it sends one). */
export function weekDates(weekStartsAt: string | undefined, now = Date.now()) {
  let start = weekStartsAt ? Date.parse(weekStartsAt) : NaN
  if (Number.isNaN(start)) {
    const today = new Date(now)
    const midnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
    start = midnight - ((today.getUTCDay() + 6) % 7) * DAY_MS
  }
  return Array.from({ length: 7 }, (_, i) => new Date(start + i * DAY_MS).toISOString().slice(0, 10))
}
