import { z } from 'zod'

const bodySchema = z.object({
  questionId: z.string().min(1).max(80),
  answer: z.union([z.number(), z.array(z.number()), z.string()]),
  // Only for open questions when the learner grades themselves (Claude not available).
  selfGrade: z.enum(['correct', 'partial', 'incorrect']).optional(),
})

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const body = await readJson(event, bodySchema)
  const { lesson } = await loadLesson(event, user)
  const { version, questions } = await currentVersion(user, lesson)
  const question = questions.find((q) => q.id === body.questionId)
  if (!question) throw createError({ statusCode: 404, statusMessage: 'question not found' })
  return answerQuestion(user, { lessonId: lesson.id, lessonVersion: version, question, answer: body.answer, selfGrade: body.selfGrade })
})
