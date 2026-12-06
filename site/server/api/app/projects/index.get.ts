export default defineEventHandler(async (event) => {
  const { db } = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const [projects, lessons, progress] = await Promise.all([
    db.from('projects').select('id, slug, title, description, language').order('created_at'),
    db.from('lessons').select('id, project_id, minutes').not('current_version_id', 'is', null),
    db.from('progress').select('lesson_id, status'),
  ])
  for (const r of [projects, lessons, progress]) if (r.error) throw r.error
  const statusOf = new Map(progress.data!.map((p) => [p.lesson_id, p.status as string]))
  return {
    projects: projects.data!.map((p) => {
      const ls = lessons.data!.filter((l) => l.project_id === p.id)
      return {
        slug: p.slug,
        title: p.title,
        description: p.description,
        language: p.language,
        lessons: ls.length,
        done: ls.filter((l) => statusOf.get(l.id) === 'done').length,
        minutes: ls.reduce((n, l) => n + l.minutes, 0),
      }
    }),
  }
})
