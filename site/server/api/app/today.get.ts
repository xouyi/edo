const DAILY_GOAL_MINUTES = 60

export default defineEventHandler(async (event) => {
  const { db } = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const [projects, lessons, progress, feedback] = await Promise.all([
    db.from('projects').select('id, slug, title').order('created_at'),
    db.from('lessons').select('id, project_id, slug, title, summary, minutes, level, kind, tags, version, sort_order, created_at').not('current_version_id', 'is', null),
    db.from('progress').select('lesson_id, status, last_version_read, scroll_position, finished_at, updated_at'),
    db.from('feedback').select('lesson_id').is('resolved_at', null),
  ])
  for (const r of [projects, lessons, progress, feedback]) if (r.error) throw r.error

  const projectOf = new Map(projects.data!.map((p) => [p.id, p]))
  const progressOf = new Map(progress.data!.map((p) => [p.lesson_id, p]))
  const open = new Map<string, number>()
  for (const f of feedback.data!) open.set(f.lesson_id, (open.get(f.lesson_id) ?? 0) + 1)
  const projectOrder = new Map(projects.data!.map((p, i) => [p.id, i]))

  const items = lessons.data!.map((l) => {
    const p = progressOf.get(l.id)
    const project = projectOf.get(l.project_id)!
    return {
      project: { slug: project.slug, title: project.title },
      lesson: { slug: l.slug, title: l.title, summary: l.summary, minutes: l.minutes, level: l.level, kind: l.kind, tags: l.tags, version: l.version },
      status: (p?.status ?? 'unread') as 'unread' | 'reading' | 'done',
      scroll: p?.scroll_position ?? 0,
      lastVersionRead: p?.last_version_read ?? null,
      updatedAt: p?.updated_at ?? null,
      openFeedback: open.get(l.id) ?? 0,
      _sort: [projectOrder.get(l.project_id) ?? 0, l.sort_order ?? Number.MAX_SAFE_INTEGER, Date.parse(l.created_at)] as const,
    }
  })
  const bySort = (a: (typeof items)[number], b: (typeof items)[number]) =>
    a._sort[0] - b._sort[0] || a._sort[1] - b._sort[1] || a._sort[2] - b._sort[2]
  const strip = ({ _sort, ...rest }: (typeof items)[number]) => rest

  return {
    goalMinutes: DAILY_GOAL_MINUTES,
    inProgress: items.filter((i) => i.status === 'reading').sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')).map(strip),
    unread: items.filter((i) => i.status === 'unread').sort(bySort).map(strip),
    updated: items.filter((i) => i.status === 'done' && i.lastVersionRead !== null && i.lastVersionRead < i.lesson.version).sort(bySort).map(strip),
    totals: { lessons: items.length, done: items.filter((i) => i.status === 'done').length },
  }
})
