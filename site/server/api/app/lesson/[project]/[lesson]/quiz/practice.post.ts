export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { project, lesson } = await loadLesson(event, user)
  const { client, model } = requireClaude()
  enforceAiLimit(event, user.id, 'ai')
  const { context } = await currentVersion(user, lesson, project.language as string)
  try {
    const questions = await generatePractice(client, model, context)
    return { questions: questions.map((q) => ({ practiceId: rememberPractice(user.id, q), ...publicQuestion(q) })) }
  } catch (e) {
    aiFailure(e)
  }
})
