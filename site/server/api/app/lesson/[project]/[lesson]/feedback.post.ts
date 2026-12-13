import { FEEDBACK_KINDS } from '@edo/format'
import { z } from 'zod'

const bodySchema = z.object({
  version: z.number().int().min(1),
  kind: z.enum(FEEDBACK_KINDS).exclude(['quiz_miss']),
  quote: z.string().trim().max(2000).optional(),
  comment: z.string().trim().max(2000).optional(),
}).refine((b) => b.quote || b.comment, { message: 'quote or comment is required' })

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readJson(event, bodySchema)
  const { lesson } = await loadLesson(event, user)
  await asHttp(enforceFeedback(user.db, user))
  if (body.version > lesson.version) throw createError({ statusCode: 400, statusMessage: 'unknown version' })
  const { data, error } = await user.db
    .from('feedback')
    .insert({ user_id: user.id, lesson_id: lesson.id, version: body.version, kind: body.kind, quote: body.quote || null, comment: body.comment || null })
    .select('id, version, kind, quote, comment, created_at')
    .single()
  if (error) throw error
  return { id: data.id, version: data.version, kind: data.kind, quote: data.quote, comment: data.comment, createdAt: data.created_at }
})
