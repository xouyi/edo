import { z } from 'zod'

// Undo for a note the tutor saved: deletes that feedback row (own lesson only) and marks the chip in the chat history.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = z.string().uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 400, statusMessage: 'invalid id' })
  const { lesson } = await loadLesson(event, user)
  const del = await user.db.from('feedback').delete().eq('id', id.data).eq('user_id', user.id).eq('lesson_id', lesson.id)
  if (del.error) throw del.error

  const rows = await user.db.from('chat_messages').select('id, activity').eq('lesson_id', lesson.id).eq('user_id', user.id).eq('role', 'assistant').order('created_at', { ascending: false }).limit(60)
  if (rows.error) throw rows.error
  for (const r of rows.data as { id: string; activity: ActivityEntry[] | null }[]) {
    const act = r.activity ?? []
    if (!act.some((a) => a.ui?.kind === 'note' && a.ui.feedbackId === id.data)) continue
    const next = act.map((a) => (a.ui?.kind === 'note' && a.ui.feedbackId === id.data ? { ...a, undone: true } : a))
    const up = await user.db.from('chat_messages').update({ activity: next }).eq('id', r.id).eq('user_id', user.id)
    if (up.error) throw up.error
    break
  }
  return { ok: true }
})
