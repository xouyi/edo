export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { lesson } = await loadLesson(event, user)
  const { data, error } = await user.db
    .from('chat_messages')
    .select('id, role, content, created_at')
    .eq('lesson_id', lesson.id)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  return {
    ai: aiEnabled(),
    messages: data.reverse().map((m) => ({ id: m.id, role: m.role as 'user' | 'assistant', content: m.content as string, createdAt: m.created_at })),
  }
})
