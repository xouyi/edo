export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { project, lesson } = await loadLesson(event, user)
  const { data, error } = await user.db
    .from('chat_messages')
    .select('id, role, content, quotes, images, activity, created_at')
    .eq('lesson_id', lesson.id)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  const { context } = await currentVersion(user, lesson, project.language as string)
  const ai = await aiEnabled(user)
  return {
    ai,
    webSearch: tutorWebSearch(ai),
    starters: starterPrompts(context),
    limits: { message: LIMITS.userMessageChars, images: LIMITS.maxImages, quotes: LIMITS.quotesPerMessage },
    messages: data.reverse().map((m) => publicMessage(m as ChatRow)),
  }
})
