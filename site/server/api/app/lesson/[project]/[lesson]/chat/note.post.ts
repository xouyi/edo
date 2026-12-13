import { z } from 'zod'

const bodySchema = z.object({ messageId: z.string().uuid() })

// "Send this to my agent": turns one exchange (the learner's question and the tutor's answer) into feedback on the lesson.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readJson(event, bodySchema)
  const { lesson } = await loadLesson(event, user)
  await asHttp(enforceFeedback(user.db, user))
  const { data: rows, error } = await user.db
    .from('chat_messages')
    .select('id, role, content, quotes, created_at')
    .eq('lesson_id', lesson.id)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  const list = (rows as { id: string; role: string; content: string; quotes: string[] | null }[]).reverse()
  const at = list.findIndex((m) => m.id === body.messageId)
  if (at < 0) throw createError({ statusCode: 404, statusMessage: 'not found' })
  const answer = list[at]!
  const question = list.slice(0, at + 1).reverse().find((m) => m.role === 'user')
  const quote = question?.quotes?.[0]
  const comment = `From the tutor chat. I asked: ${clipText(question?.content ?? '', 500)}${answer.role === 'assistant' ? ` The tutor answered: ${clipText(answer.content, 900)}` : ''} Please make the lesson cover this.`
  const { data, error: ie } = await user.db
    .from('feedback')
    .insert({ user_id: user.id, lesson_id: lesson.id, version: lesson.version, kind: 'note', quote: quote ? clipText(quote, 1000) : null, comment: comment.slice(0, 2000) })
    .select('id')
    .single()
  if (ie) throw ie
  return { id: data.id as string, text: clipText(question?.content ?? answer.content, 120) }
})

function clipText(s: string, n: number): string {
  return s.replace(/\s+/g, ' ').trim().slice(0, n)
}
