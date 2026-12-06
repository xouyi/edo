export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { data: project, error } = await user.db.from('projects').select('id, slug, title, description, language').eq('slug', appSlug(event, 'project')).maybeSingle()
  if (error) throw error
  if (!project) throw createError({ statusCode: 404, statusMessage: 'not found' })

  const { data: lessons, error: le } = await user.db
    .from('lessons')
    .select('id, slug, title, summary, minutes, level, kind, tags, version, sort_order, created_at')
    .eq('project_id', project.id)
    .not('current_version_id', 'is', null)
    .order('sort_order', { nullsFirst: false })
    .order('created_at')
  if (le) throw le
  const ids = lessons.map((l) => l.id)
  const [progress, feedback] = ids.length
    ? await Promise.all([
        user.db.from('progress').select('lesson_id, status, last_version_read, scroll_position').in('lesson_id', ids),
        user.db.from('feedback').select('lesson_id').is('resolved_at', null).in('lesson_id', ids),
      ])
    : [{ data: [], error: null }, { data: [], error: null }]
  if (progress.error) throw progress.error
  if (feedback.error) throw feedback.error
  const progressOf = new Map(progress.data!.map((p) => [p.lesson_id, p]))
  const open = new Map<string, number>()
  for (const f of feedback.data!) open.set(f.lesson_id, (open.get(f.lesson_id) ?? 0) + 1)

  return {
    project: { slug: project.slug, title: project.title, description: project.description, language: project.language },
    lessons: lessons.map((l) => {
      const p = progressOf.get(l.id)
      return {
        slug: l.slug,
        title: l.title,
        summary: l.summary,
        minutes: l.minutes,
        level: l.level,
        kind: l.kind,
        tags: l.tags,
        version: l.version,
        status: (p?.status ?? 'unread') as 'unread' | 'reading' | 'done',
        scroll: p?.scroll_position ?? 0,
        updated: p?.status === 'done' && p.last_version_read !== null && p.last_version_read < l.version,
        openFeedback: open.get(l.id) ?? 0,
      }
    }),
  }
})
