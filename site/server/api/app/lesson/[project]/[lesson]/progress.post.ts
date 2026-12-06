import { z } from 'zod'

const bodySchema = z.object({
  version: z.number().int().min(1),
  /** `reading` never downgrades a finished lesson; `done` is explicit. */
  status: z.enum(['reading', 'done']).optional(),
  scroll: z.number().min(0).max(1).optional(),
})

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readJson(event, bodySchema)
  const { lesson } = await loadLesson(event, user)
  if (body.version > lesson.version) throw createError({ statusCode: 400, statusMessage: 'unknown version' })

  const { data: cur, error } = await user.db.from('progress').select('*').eq('lesson_id', lesson.id).maybeSingle()
  if (error) throw error

  const now = new Date().toISOString()
  const row = {
    user_id: user.id,
    lesson_id: lesson.id,
    status: cur?.status ?? 'unread',
    last_version_read: cur?.last_version_read ?? null,
    scroll_position: cur?.scroll_position ?? 0,
    started_at: cur?.started_at ?? null,
    finished_at: cur?.finished_at ?? null,
    updated_at: now,
  }
  // Reading an old version never moves the scroll position of the latest one.
  const onLatest = body.version === lesson.version
  if (body.scroll !== undefined && onLatest) row.scroll_position = body.scroll
  if (body.status === 'done') {
    row.status = 'done'
    row.finished_at = now
    row.last_version_read = body.version
    row.started_at ??= now
  } else if (body.status === 'reading' && onLatest && row.status === 'unread') {
    row.status = 'reading'
    row.started_at ??= now
    row.last_version_read = body.version
  }

  const { error: ue } = await user.db.from('progress').upsert(row, { onConflict: 'user_id,lesson_id' })
  if (ue) throw ue
  return { status: row.status, scroll: row.scroll_position, lastVersionRead: row.last_version_read }
})
