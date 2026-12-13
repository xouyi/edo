import type { FeedbackItem, FeedbackKind, ListFeedbackResponse } from '@edo/format'

export default defineApiHandler(async (event, auth): Promise<ListFeedbackResponse> => {
  const project = await ownedProject(auth.userId, slugParam(event, 'project'))
  const status = getQuery(event).status ?? 'open'
  if (status !== 'open' && status !== 'all') throw new HttpProblem(400, 'invalid_status', 'status must be "open" or "all"')
  const db = serviceClient()

  const { data: lessons, error } = await db.from('lessons').select('id, slug').eq('user_id', auth.userId).eq('project_id', project.id)
  if (error) throw error
  if (!lessons.length) return { feedback: [] }
  const slugOf = new Map(lessons.map((l) => [l.id, l.slug as string]))

  // Chunked so the ids never make the request URL too long.
  const ids = [...slugOf.keys()]
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100))
  const pages = await Promise.all(
    chunks.map(async (chunk) => {
      let q = db
        .from('feedback')
        .select('id, lesson_id, version, kind, quote, comment, created_at, resolved_at')
        .eq('user_id', auth.userId)
        .in('lesson_id', chunk)
      if (status === 'open') q = q.is('resolved_at', null)
      const { data, error: fe } = await q
      if (fe) throw fe
      return data
    }),
  )
  const data = pages.flat().sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0))

  return {
    feedback: data.map((f): FeedbackItem => ({
      id: f.id,
      lesson: slugOf.get(f.lesson_id)!,
      version: f.version,
      kind: f.kind as FeedbackKind,
      quote: f.quote,
      comment: f.comment,
      createdAt: f.created_at,
      resolvedAt: f.resolved_at,
    })),
  }
})
