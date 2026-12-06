export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { lesson } = await loadLesson(event, user)
  const { error } = await user.db.from('chat_messages').delete().eq('lesson_id', lesson.id).eq('user_id', user.id)
  if (error) throw error
  return { ok: true }
})
