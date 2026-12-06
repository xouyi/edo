import { z } from 'zod'

const bodySchema = z.object({
  cardId: z.string().uuid(),
  answer: z.union([z.number(), z.array(z.number()), z.string()]),
  selfGrade: z.enum(['correct', 'partial', 'incorrect']).optional(),
})

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const body = await readJson(event, bodySchema)
  const card = await user.db
    .from('quiz_cards')
    .select('id, question_id, lesson_id, active')
    .eq('id', body.cardId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (card.error) throw card.error
  const c = card.data
  if (!c || !c.active) throw createError({ statusCode: 404, statusMessage: 'not found' })
  const lesson = await user.db.from('lessons').select('id, version, current_version_id').eq('id', c.lesson_id).eq('user_id', user.id).single()
  if (lesson.error) throw lesson.error
  const { questions } = await currentVersion(user, lesson.data)
  const question = questions.find((q) => q.id === c.question_id)
  if (!question) throw createError({ statusCode: 404, statusMessage: 'question not found' })
  return answerQuestion(user, { lessonId: lesson.data.id, lessonVersion: lesson.data.version, question, answer: body.answer, selfGrade: body.selfGrade })
})
