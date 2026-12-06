// Every lesson with its project and status: feeds the command palette. Titles only, no bodies.
export default defineEventHandler(async (event) => {
  const { db } = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const [projects, lessons, progress] = await Promise.all([
    db.from('projects').select('id, slug, title').order('created_at'),
    db.from('lessons').select('id, project_id, slug, title, minutes, sort_order, created_at').not('current_version_id', 'is', null).order('sort_order', { nullsFirst: false }).order('created_at'),
    db.from('progress').select('lesson_id, status'),
  ])
  for (const r of [projects, lessons, progress]) if (r.error) throw r.error
  const projectOf = new Map(projects.data!.map((p) => [p.id as string, p]))
  const statusOf = new Map(progress.data!.map((p) => [p.lesson_id as string, p.status as 'unread' | 'reading' | 'done']))
  return {
    projects: projects.data!.map((p) => ({ slug: p.slug as string, title: p.title as string })),
    lessons: lessons.data!.flatMap((l) => {
      const p = projectOf.get(l.project_id as string)
      return p ? [{ project: { slug: p.slug as string, title: p.title as string }, slug: l.slug as string, title: l.title as string, minutes: l.minutes as number, status: statusOf.get(l.id as string) ?? 'unread' }] : []
    }),
  }
})
