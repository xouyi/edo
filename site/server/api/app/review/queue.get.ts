export default defineEventHandler(async (event) => {
  const { db, id: userId } = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const now = new Date().toISOString()
  const cards = await db
    .from('quiz_cards')
    .select('id, question_id, due_at, lessons!inner(id, slug, title, current_version_id, project_id)')
    .eq('user_id', userId)
    .eq('active', true)
    .not('due_at', 'is', null)
    .lte('due_at', now)
    .order('due_at', { ascending: true })
    .limit(REVIEW_SESSION_SIZE)
  if (cards.error) throw cards.error

  type L = { id: string; slug: string; title: string; current_version_id: string | null; project_id: string }
  const rows = (cards.data as unknown as { id: string; question_id: string; due_at: string; lessons: L }[])
  const versionIds = [...new Set(rows.map((r) => r.lessons.current_version_id).filter((v): v is string => !!v))]
  const projectIds = [...new Set(rows.map((r) => r.lessons.project_id))]
  const [versions, projects] = await Promise.all([
    versionIds.length ? db.from('lesson_versions').select('id, quiz').in('id', versionIds) : { data: [], error: null },
    projectIds.length ? db.from('projects').select('id, slug, title').in('id', projectIds) : { data: [], error: null },
  ])
  if (versions.error) throw versions.error
  if (projects.error) throw projects.error
  const quizOf = new Map(versions.data!.map((v) => [v.id as string, questionsOf(v.quiz)]))
  const projectOf = new Map(projects.data!.map((p) => [p.id as string, p]))

  const items = rows.flatMap((r) => {
    const q = quizOf.get(r.lessons.current_version_id ?? '')?.find((x) => x.id === r.question_id)
    const p = projectOf.get(r.lessons.project_id)
    return q && p
      ? [{ cardId: r.id, project: { slug: p.slug as string, title: p.title as string }, lesson: { slug: r.lessons.slug, title: r.lessons.title }, question: publicQuestion(q) }]
      : []
  })
  return { items }
})
