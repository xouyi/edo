export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { lesson } = await loadLesson(event, user)
  const { version, questions } = await currentVersion(user, lesson)
  return { version, ai: await aiEnabled(user), questions: questions.map(publicQuestion) }
})
