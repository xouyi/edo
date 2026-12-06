import { parse as parseYaml } from 'yaml'
import type { ZodError, ZodTypeAny, z } from 'zod'
import { lessonFrontmatterSchema, projectConfigSchema, quizSchema } from './schema.ts'
import type { LessonFrontmatter, ProjectConfig, Quiz } from './schema.ts'

export interface Issue {
  /** File the issue is in, relative to the lesson or project directory. */
  file: string
  /** Dotted path inside the file's data, empty for whole-file problems. */
  path: string
  message: string
}

export type Result<T> = { ok: true; value: T } | { ok: false; issues: Issue[] }

function zodIssues(file: string, error: ZodError): Issue[] {
  return error.issues.map((i) => ({ file, path: i.path.join('.'), message: i.message }))
}

function validateYaml<S extends ZodTypeAny>(file: string, text: string, schema: S): Result<z.infer<S>> {
  let data: unknown
  try {
    data = parseYaml(text)
  } catch (e) {
    return { ok: false, issues: [{ file, path: '', message: `invalid YAML: ${(e as Error).message}` }] }
  }
  const parsed = schema.safeParse(data ?? {})
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, issues: zodIssues(file, parsed.error) }
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

/** Splits `lesson.md` into validated frontmatter and the markdown body. */
export function parseLesson(text: string): Result<{ frontmatter: LessonFrontmatter; body: string }> {
  const file = 'lesson.md'
  const m = FRONTMATTER_RE.exec(text.replace(/^﻿/, ''))
  if (!m) {
    return { ok: false, issues: [{ file, path: '', message: 'missing frontmatter block (--- ... ---) at the top' }] }
  }
  const fm = validateYaml(file, m[1] ?? '', lessonFrontmatterSchema)
  if (!fm.ok) return fm
  const body = text.replace(/^﻿/, '').slice(m[0].length).trim()
  if (!body) return { ok: false, issues: [{ file, path: '', message: 'lesson body is empty' }] }
  return { ok: true, value: { frontmatter: fm.value, body } }
}

export function parseQuiz(text: string): Result<Quiz> {
  return validateYaml('quiz.yaml', text, quizSchema)
}

export function parseProjectConfig(text: string): Result<ProjectConfig> {
  return validateYaml('config.yaml', text, projectConfigSchema)
}

/** Relative `assets/...` and `html/...` paths referenced from markdown images and links. */
export function localReferences(body: string): string[] {
  const refs = new Set<string>()
  const re = /\]\(\s*<?((?:\.\/)?(?:assets|html)\/[^)\s>#?]+)/g
  for (const m of body.matchAll(re)) refs.add((m[1] ?? '').replace(/^\.\//, ''))
  return [...refs]
}
