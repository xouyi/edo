import type { ListLessonsResponse, RemoteLesson } from '@edo/format'

export default defineApiHandler(async (event, auth): Promise<ListLessonsResponse> => {
  const project = await ownedProject(auth.userId, slugParam(event, 'project'))
  const db = serviceClient()

  const { data: lessons, error } = await db
    .from('lessons')
    .select('id, slug, title, version, current_version_id, updated_at')
    .eq('user_id', auth.userId)
    .eq('project_id', project.id)
    .order('created_at')
  if (error) throw error
  if (!lessons.length) return { lessons: [] }

  const ids = lessons.map((l) => l.id)
  const versionIds = lessons.map((l) => l.current_version_id).filter(Boolean)
  const [versions, progress, feedback] = await Promise.all([
    db.from('lesson_versions').select('id, content_hash').eq('user_id', auth.userId).in('id', versionIds),
    db.from('progress').select('lesson_id, status').eq('user_id', auth.userId).in('lesson_id', ids),
    db.from('feedback').select('lesson_id').eq('user_id', auth.userId).is('resolved_at', null).in('lesson_id', ids),
  ])
  for (const r of [versions, progress, feedback]) if (r.error) throw r.error

  const hashOf = new Map(versions.data!.map((v) => [v.id, v.content_hash as string]))
  const statusOf = new Map(progress.data!.map((p) => [p.lesson_id, p.status as RemoteLesson['status']]))
  const open = new Map<string, number>()
  for (const f of feedback.data!) open.set(f.lesson_id, (open.get(f.lesson_id) ?? 0) + 1)

  return {
    lessons: lessons
      .filter((l) => l.current_version_id && hashOf.has(l.current_version_id))
      .map((l) => ({
        slug: l.slug,
        title: l.title,
        version: l.version,
        contentHash: hashOf.get(l.current_version_id)!,
        updatedAt: l.updated_at,
        status: statusOf.get(l.id) ?? 'unread',
        openFeedback: open.get(l.id) ?? 0,
      })),
  }
})
