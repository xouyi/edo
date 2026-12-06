// Daily goal and streak, as pure functions. "Today" is the learner's calendar day, so every function takes a
// time zone (IANA name); the browser sends its own.

export const DAILY_GOAL_MINUTES = 60
/** Same convention as the Today page and the review plan: one minute of the daily goal per review question. */
export const REVIEW_MINUTES_PER_QUESTION = 1

/** A valid IANA zone, or UTC. */
export function safeZone(tz: unknown): string {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return 'UTC'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return tz
  } catch {
    return 'UTC'
  }
}

/** `YYYY-MM-DD` of an instant in a time zone. */
export function dayKey(when: Date | string | number, tz: string): string {
  const d = new Date(when)
  if (Number.isNaN(d.getTime())) return ''
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** Calendar arithmetic on day keys (no time zone involved). */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** The last `n` day keys ending at `today`, oldest first. */
export function lastDays(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)))
}

export interface ProgressRow {
  minutes: number
  status: 'unread' | 'reading' | 'done'
  /** 0..1 */
  scroll: number
  finishedAt: string | null
  updatedAt: string | null
}

/**
 * Minutes read today. edo does not log reading sessions, so this is derived from `progress`:
 * - a lesson finished today counts its full estimated minutes;
 * - a lesson still being read and touched today counts `minutes x scroll position`.
 * It is an estimate: a lesson started yesterday and continued today is credited its whole position today.
 */
export function minutesReadToday(rows: ProgressRow[], today: string, tz: string): number {
  let total = 0
  for (const r of rows) {
    if (r.finishedAt && dayKey(r.finishedAt, tz) === today) total += r.minutes
    else if (r.status === 'reading' && r.updatedAt && dayKey(r.updatedAt, tz) === today) total += r.minutes * Math.min(1, Math.max(0, r.scroll))
  }
  return Math.round(total)
}

export interface Streak { current: number; best: number; activeToday: boolean }

/**
 * Consecutive days with activity (a finished lesson or a review). The streak is still alive while today has no
 * activity yet: it counts back from yesterday and only ends once a whole day is missed.
 */
export function computeStreak(activeDays: ReadonlySet<string>, today: string): Streak {
  const activeToday = activeDays.has(today)
  let current = 0
  for (let d = activeToday ? today : addDays(today, -1); activeDays.has(d); d = addDays(d, -1)) current++
  const sorted = [...activeDays].sort()
  let best = 0
  let run = 0
  let prev = ''
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return { current, best: Math.max(best, current), activeToday }
}
