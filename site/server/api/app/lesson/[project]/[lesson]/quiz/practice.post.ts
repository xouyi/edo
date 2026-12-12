export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { project, lesson } = await loadLesson(event, user)
  const { client, model } = await requireClaude(user)
  edoSecret() // fail before spending a Claude call
  enforceAiLimit(event, user.id, 'ai')
  const { context } = await currentVersion(user, lesson, project.language as string)
  try {
    const questions = await generatePractice(client, model, context)
    return { questions: questions.map((q) => ({ practiceId: sealPractice(user.id, q), ...publicQuestion(q) })) }
  } catch (e) {
    aiFailure(e)
  }
})
