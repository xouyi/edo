import { loadLesson } from '@edo/format/node'
import type { LoadedLesson } from '@edo/format/node'
import type { Issue } from '@edo/format'
import { pmap } from './io.ts'
import { lessonDir } from './project.ts'
import type { Project } from './project.ts'
import { scanLessonDir } from './secrets.ts'
import { checkVideo } from './youtube.ts'
import type { VideoResult } from './youtube.ts'

export interface LessonCheck {
  slug: string
  lesson?: LoadedLesson
  issues: Issue[]
  warnings: Issue[]
}

/** Schema + file references + secret scan, and (unless offline) the live YouTube check. */
export async function checkLessons(p: Project, slugs: string[], opts: { offline?: boolean } = {}): Promise<LessonCheck[]> {
  const checks = await pmap(slugs, 4, async (slug): Promise<LessonCheck> => {
    const dir = lessonDir(p, slug)
    const [loaded, secrets] = await Promise.all([loadLesson(dir, slug), scanLessonDir(dir)])
    const issues = [...loaded.issues, ...secrets]
    // `edo new` leaves these markers; an unedited scaffold must never be published.
    const m = loaded.lesson?.manifest
    if (m && `${m.frontmatter.summary}\n${m.body}`.includes('TODO(edo)')) {
      issues.push({ file: 'lesson.md', path: '', message: 'still contains TODO(edo) scaffold text; write the lesson first' })
    }
    return { slug, lesson: loaded.lesson, issues, warnings: [] }
  })
  if (opts.offline) return checks

  const urls = [...new Set(checks.flatMap((c) => c.lesson?.manifest.frontmatter.videos.map((v) => v.url) ?? []))]
  const results = new Map<string, VideoResult>()
  await pmap(urls, 4, async (url) => void results.set(url, await checkVideo(url)))
  for (const c of checks) {
    c.lesson?.manifest.frontmatter.videos.forEach((v, i) => {
      const r = results.get(v.url)
      const at = { file: 'lesson.md', path: `videos.${i}.url` }
      if (r?.status === 'missing') c.issues.push({ ...at, message: `video does not exist: ${r.reason}` })
      else if (r?.status === 'unknown') c.warnings.push({ ...at, message: `video not verified: ${r.reason}` })
    })
  }
  return checks
}
