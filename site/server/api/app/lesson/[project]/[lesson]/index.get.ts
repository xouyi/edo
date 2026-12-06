import type { LessonFrontmatter } from '@edo/format'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { project, lesson } = await loadLesson(event, user)

  const q = getQuery(event).version
  const wanted = q === undefined ? lesson.version : versionNumber.safeParse(q)
  if (typeof wanted !== 'number' && !wanted.success) throw createError({ statusCode: 400, statusMessage: 'invalid version' })
  const version = typeof wanted === 'number' ? wanted : wanted.data

  const [versions, progress, feedback] = await Promise.all([
    user.db.from('lesson_versions').select('id, version, change_note, created_at, content_hash').eq('lesson_id', lesson.id).order('version', { ascending: false }),
    user.db.from('progress').select('status, last_version_read, scroll_position, started_at, finished_at').eq('lesson_id', lesson.id).maybeSingle(),
    user.db.from('feedback').select('id, version, kind, quote, comment, created_at').eq('lesson_id', lesson.id).is('resolved_at', null).order('created_at', { ascending: false }),
  ])
  for (const r of [versions, progress, feedback]) if (r.error) throw r.error

  const chosen = versions.data!.find((v) => v.version === version)
  if (!chosen) throw createError({ statusCode: 404, statusMessage: 'version not found' })
  const { data: full, error } = await user.db.from('lesson_versions').select('frontmatter, body, quiz, files').eq('id', chosen.id).single()
  if (error) throw error

  const quiz = full.quiz as { questions?: unknown[] } | null
  return {
    project: { slug: project.slug, title: project.title },
    lesson: { slug: lesson.slug, latestVersion: lesson.version },
    version: {
      number: chosen.version,
      createdAt: chosen.created_at,
      changeNote: chosen.change_note,
      frontmatter: full.frontmatter as LessonFrontmatter,
      body: full.body as string,
      files: (full.files as { path: string }[]).map((f) => f.path),
      // Answers stay on the server until the quiz UI needs them.
      questionCount: quiz?.questions?.length ?? 0,
    },
    versions: versions.data!.map((v) => ({ number: v.version, createdAt: v.created_at, changeNote: v.change_note })),
    progress: progress.data
      ? { status: progress.data.status, lastVersionRead: progress.data.last_version_read, scroll: progress.data.scroll_position }
      : { status: 'unread', lastVersionRead: null, scroll: 0 },
    feedback: feedback.data!.map((f) => ({ id: f.id, version: f.version, kind: f.kind, quote: f.quote, comment: f.comment, createdAt: f.created_at })),
  }
})
