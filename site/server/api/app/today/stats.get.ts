// Daily goal and streak for the Today page. Read-only, derived from `progress` and `quiz_reviews`; no schema change.
// `?tz=Europe/Berlin` is the learner's IANA time zone (the browser sends it); without it, UTC days are used.
const HISTORY_DAYS = 400
const PAGE = 1000
const MAX_PAGES = 5

export default defineEventHandler(async (event) => {
  const { db } = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const tz = safeZone(getQuery(event).tz)
  const now = new Date()
  const today = dayKey(now, tz)
  const since = new Date(now.getTime() - HISTORY_DAYS * 86_400_000).toISOString()

  const [progress, lessons] = await Promise.all([
    db.from('progress').select('lesson_id, status, scroll_position, finished_at, updated_at'),
    db.from('lessons').select('id, minutes').not('current_version_id', 'is', null),
  ])
  if (progress.error) throw progress.error
  if (lessons.error) throw lessons.error
  const minutesOf = new Map(lessons.data!.map((l) => [l.id as string, l.minutes as number]))

  // Review timestamps, newest first, a few pages deep: enough for the goal, the week and any realistic streak.
  const reviewDays = new Map<string, number>()
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = await db.from('quiz_reviews').select('created_at').gte('created_at', since).order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
    if (r.error) throw r.error
    for (const row of r.data!) {
      const k = dayKey(row.created_at as string, tz)
      reviewDays.set(k, (reviewDays.get(k) ?? 0) + 1)
    }
    if (r.data!.length < PAGE) break
  }

  const rows = progress.data!.flatMap((p) => {
    const minutes = minutesOf.get(p.lesson_id as string)
    return minutes === undefined ? [] : [{ minutes, status: p.status as 'unread' | 'reading' | 'done', scroll: p.scroll_position as number, finishedAt: p.finished_at as string | null, updatedAt: p.updated_at as string | null }]
  })
  const finishedDays = new Set(rows.flatMap((r) => (r.finishedAt ? [dayKey(r.finishedAt, tz)] : [])))
  const active = new Set([...finishedDays, ...reviewDays.keys()])

  const readMinutes = minutesReadToday(rows, today, tz)
  const reviewsToday = reviewDays.get(today) ?? 0
  return {
    tz,
    today,
    goalMinutes: DAILY_GOAL_MINUTES,
    readMinutes,
    reviewMinutes: reviewsToday * REVIEW_MINUTES_PER_QUESTION,
    reviewsToday,
    lessonsFinishedToday: rows.filter((r) => r.finishedAt && dayKey(r.finishedAt, tz) === today).length,
    streak: computeStreak(active, today),
    week: lastDays(today, 7).map((date) => ({ date, active: active.has(date), reviews: reviewDays.get(date) ?? 0, finished: finishedDays.has(date) })),
  }
})
