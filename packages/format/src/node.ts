import { createHash } from 'node:crypto'
import { readdir, readFile, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { localReferences, parseLesson, parseQuiz } from './parse.ts'
import type { Issue } from './parse.ts'
import {
  CONTENT_TYPES,
  FORMAT_VERSION,
  MAX_FILE_BYTES,
  MAX_LESSON_BYTES,
  lessonFilePathSchema,
  slugSchema,
} from './schema.ts'
import type { LessonFile, LessonManifest } from './schema.ts'

export const sha256 = (data: string | Uint8Array): string => createHash('sha256').update(data).digest('hex')

/**
 * Hash that identifies one exact state of a lesson directory. The site stores a new
 * version only when it changes. Input: one `<sha256>  <path>\n` line per file, sorted by path.
 */
export function contentHash(entries: { path: string; sha256: string }[]): string {
  const lines = [...entries]
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .map((e) => `${e.sha256}  ${e.path}\n`)
  return sha256(lines.join(''))
}

async function walk(root: string, rel = ''): Promise<string[]> {
  const out: string[] = []
  for (const entry of await readdir(join(root, rel), { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const p = rel ? `${rel}/${entry.name}` : entry.name
    if (entry.isDirectory()) out.push(...(await walk(root, p)))
    else if (entry.isFile()) out.push(p)
  }
  return out
}

export interface LoadedLesson {
  slug: string
  manifest: LessonManifest
  /** Absolute path of every entry in `manifest.files`, keyed by its relative path. */
  filePaths: Record<string, string>
}

/**
 * Reads and validates `.edo/lessons/<slug>/`. Never throws for content problems:
 * they come back as issues so the CLI can print all of them at once.
 */
export async function loadLesson(dir: string, slug: string): Promise<{ lesson?: LoadedLesson; issues: Issue[] }> {
  const issues: Issue[] = []
  const add = (file: string, message: string, path = '') => issues.push({ file, path, message })

  const slugCheck = slugSchema.safeParse(slug)
  if (!slugCheck.success) add('.', `directory name "${slug}": ${slugCheck.error.issues[0]?.message}`)

  let all: string[]
  try {
    all = await walk(dir)
  } catch {
    return { issues: [{ file: '.', path: '', message: 'lesson directory not found' }] }
  }
  if (!all.includes('lesson.md')) return { issues: [...issues, { file: 'lesson.md', path: '', message: 'file is missing' }] }

  const hashEntries: { path: string; sha256: string }[] = []
  const files: LessonFile[] = []
  const filePaths: Record<string, string> = {}
  let total = 0

  for (const path of all) {
    const abs = join(dir, path)
    if (path === 'lesson.md' || path === 'quiz.yaml') {
      hashEntries.push({ path, sha256: sha256(await readFile(abs)) })
      continue
    }
    const pathCheck = lessonFilePathSchema.safeParse(path)
    if (!pathCheck.success) {
      add(path, `unexpected file: ${pathCheck.error.issues[0]?.message}`)
      continue
    }
    const contentType = CONTENT_TYPES[extname(path).toLowerCase()]
    if (!contentType) {
      add(path, `file type not allowed (allowed: ${Object.keys(CONTENT_TYPES).join(' ')})`)
      continue
    }
    if (path.startsWith('html/') !== (contentType === 'text/html')) {
      add(path, 'html files belong in html/, media files in assets/')
      continue
    }
    const { size } = await stat(abs)
    if (size > MAX_FILE_BYTES) {
      add(path, `file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB`)
      continue
    }
    total += size
    const hash = sha256(await readFile(abs))
    hashEntries.push({ path, sha256: hash })
    files.push({ path, sha256: hash, size, contentType })
    filePaths[path] = abs
  }
  if (total > MAX_LESSON_BYTES) add('.', `lesson files exceed ${MAX_LESSON_BYTES / 1024 / 1024} MB in total`)

  const parsed = parseLesson(await readFile(join(dir, 'lesson.md'), 'utf8'))
  if (!parsed.ok) return { issues: [...issues, ...parsed.issues] }
  const { frontmatter, body } = parsed.value

  let quiz: LessonManifest['quiz'] = null
  if (all.includes('quiz.yaml')) {
    const q = parseQuiz(await readFile(join(dir, 'quiz.yaml'), 'utf8'))
    if (q.ok) quiz = q.value
    else issues.push(...q.issues)
  }

  const present = new Set(files.map((f) => f.path))
  for (const ref of localReferences(body)) {
    if (!present.has(ref)) add('lesson.md', `links to "${ref}" but that file does not exist`)
  }
  frontmatter.html.forEach((h, i) => {
    if (!present.has(h.file)) add('lesson.md', `"${h.file}" does not exist`, `html.${i}.file`)
  })

  if (issues.length) return { issues }
  return {
    issues,
    lesson: {
      slug,
      filePaths,
      manifest: {
        formatVersion: FORMAT_VERSION,
        contentHash: contentHash(hashEntries),
        frontmatter,
        body,
        quiz,
        files,
      },
    },
  }
}
