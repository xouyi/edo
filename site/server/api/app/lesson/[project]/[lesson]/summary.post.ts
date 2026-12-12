// "Remind me what this lesson said": a five-bullet refresher on demand. Not stored.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { project, lesson } = await loadLesson(event, user)
  const { client, model } = await requireClaude(user)
  enforceAiLimit(event, user.id, 'ai')
  const { context } = await currentVersion(user, lesson, project.language as string)
  try {
    return { summary: await summarizeLesson(client, model, context) }
  } catch (e) {
    aiFailure(e)
  }
})
