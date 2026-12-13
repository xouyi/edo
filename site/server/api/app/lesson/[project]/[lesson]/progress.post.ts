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

  // Each request writes only the columns it means to change, and the unread -> reading step is conditional in the
  // database. A scroll save that overlaps "Mark as done" can therefore never write an older status back over it.
  const now = new Date().toISOString()
  const key = { user_id: user.id, lesson_id: lesson.id, updated_at: now }
  const progress = () => user.db.from('progress')
  const ok = (r: { error: unknown }) => { if (r.error) throw r.error }

  // Reading an old version never moves the scroll position of the latest one.
  const onLatest = body.version === lesson.version
  const scroll = body.scroll !== undefined && onLatest ? { scroll_position: body.scroll } : {}
  if (body.status === 'done') {
    ok(await progress().upsert({ ...key, ...scroll, status: 'done', finished_at: now, last_version_read: body.version }, { onConflict: 'user_id,lesson_id' }))
    ok(await progress().update({ started_at: now }).eq('user_id', user.id).eq('lesson_id', lesson.id).is('started_at', null))
  } else {
    ok(await progress().upsert({ ...key, ...scroll }, { onConflict: 'user_id,lesson_id' }))
    if (body.status === 'reading' && onLatest) {
      ok(await progress().update({ status: 'reading', started_at: now, last_version_read: body.version }).eq('user_id', user.id).eq('lesson_id', lesson.id).eq('status', 'unread'))
    }
  }
  const { data: row, error } = await progress().select('status, scroll_position, last_version_read').eq('user_id', user.id).eq('lesson_id', lesson.id).single()
  if (error) throw error
  return { status: row.status, scroll: row.scroll_position, lastVersionRead: row.last_version_read }
})
