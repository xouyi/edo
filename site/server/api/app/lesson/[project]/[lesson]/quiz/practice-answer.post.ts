import { z } from 'zod'

const bodySchema = z.object({
  practiceId: z.string().min(1).max(20_000),
  answer: z.union([z.number(), z.array(z.number()), z.string()]),
  selfGrade: z.enum(['correct', 'partial', 'incorrect']).optional(),
})

// practiceId is the sealed token from practice.post.ts. Practice questions are graded and shown, never stored: no review row, no card.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const body = await readJson(event, bodySchema)
  await loadLesson(event, user)
  const question = openPractice(user.id, body.practiceId)
  if (!question) throw createError({ statusCode: 410, statusMessage: 'practice question expired' })
  const ev = await evaluateAnswer(question, body.answer, body.selfGrade, await graderFor(user))
  if (ev.status === 'invalid') throw createError({ statusCode: 400, statusMessage: 'invalid answer' })
  const reveal = revealOf(question)
  if (ev.status === 'self_grade') return { selfGrade: true, ...reveal }
  return { selfGrade: false, result: ev.result, feedback: ev.feedback, ...reveal }
})
