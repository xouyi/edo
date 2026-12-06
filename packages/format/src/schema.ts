import { z } from 'zod'

/** Version of the on-disk `.edo/` format and of the HTTP API payloads. */
export const FORMAT_VERSION = '1'

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const slugSchema = z
  .string()
  .max(80)
  .regex(SLUG_RE, 'must be lowercase letters, digits and single dashes (kebab-case)')

export const AGENTS = ['claude', 'codex', 'antigravity'] as const
export type AgentName = (typeof AGENTS)[number]

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD')
const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/)

// ---------------------------------------------------------------------------
// .edo/config.yaml
// ---------------------------------------------------------------------------

export const projectConfigSchema = z.object({
  /** Format version this project was initialised with. */
  edo: z.string().default(FORMAT_VERSION),
  slug: slugSchema,
  title: z.string().min(1).max(120),
  description: z.string().max(500).default(''),
  /** Language lessons are written in (BCP 47). */
  language: z.string().min(2).max(10).default('tr'),
  /** Coding agents the skills are installed for. */
  agents: z.array(z.enum(AGENTS)).default(['claude']),
  /** Version of the skills bundle installed by `edo init` / `edo update`. */
  skills: z.string().optional(),
})
export type ProjectConfig = z.infer<typeof projectConfigSchema>

// ---------------------------------------------------------------------------
// lessons/<slug>/lesson.md frontmatter
// ---------------------------------------------------------------------------

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'])

/** Returns the 11-character video id of a YouTube URL, or null if it is not one. */
export function youtubeId(url: string): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || !YOUTUBE_HOSTS.has(u.hostname)) return null
  let id: string | null | undefined
  if (u.hostname === 'youtu.be') id = u.pathname.slice(1)
  else if (u.pathname === '/watch') id = u.searchParams.get('v')
  else {
    const m = /^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname)
    id = m?.[1]
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
}

export const videoSchema = z.object({
  url: z.string().refine((u) => youtubeId(u) !== null, 'must be an https YouTube video URL'),
  title: z.string().min(1).max(200),
  channel: z.string().max(120).optional(),
  /** Why this video is worth watching for this lesson (one sentence). */
  why: z.string().max(300).optional(),
})
export type Video = z.infer<typeof videoSchema>

export const htmlEntrySchema = z.object({
  /** Path relative to the lesson directory; must be inside `html/`. */
  file: z.string().regex(/^html\/[A-Za-z0-9._-]+\.html$/, 'must be html/<name>.html'),
  title: z.string().min(1).max(120),
})

export const sourceSchema = z.object({
  url: z.string().url(),
  title: z.string().min(1).max(200),
})

export const LEVELS = ['beginner', 'intermediate', 'advanced'] as const
export const KINDS = ['project', 'research'] as const

export const lessonFrontmatterSchema = z.object({
  title: z.string().min(1).max(120),
  /** One or two sentences shown on cards and in the daily queue. */
  summary: z.string().min(1).max(300),
  tags: z.array(z.string().min(1).max(40)).max(10).default([]),
  level: z.enum(LEVELS).default('intermediate'),
  /** Estimated reading time. Lessons longer than this must be split. */
  minutes: z.number().int().min(1).max(20),
  /** `project`: explains something in this codebase. `research`: a topic learned from scratch. */
  kind: z.enum(KINDS).default('project'),
  /** Position inside the project; lessons without it sort by `created`. */
  order: z.number().optional(),
  videos: z.array(videoSchema).max(8).default([]),
  html: z.array(htmlEntrySchema).max(8).default([]),
  sources: z.array(sourceSchema).max(20).default([]),
  created: dateSchema,
  updated: dateSchema.optional(),
})
export type LessonFrontmatter = z.infer<typeof lessonFrontmatterSchema>

// ---------------------------------------------------------------------------
// lessons/<slug>/quiz.yaml
// ---------------------------------------------------------------------------

const questionBase = {
  /** Stable id: spaced-repetition state on the site is keyed by it. Never reuse or renumber. */
  id: slugSchema,
  prompt: z.string().min(1).max(1000),
  explanation: z.string().max(2000).optional(),
}

export const questionSchema = z.discriminatedUnion('type', [
  z.object({
    ...questionBase,
    type: z.literal('single'),
    options: z.array(z.string().min(1).max(500)).min(2).max(6),
    /** Zero-based index of the correct option. */
    answer: z.number().int().min(0),
  }),
  z.object({
    ...questionBase,
    type: z.literal('multi'),
    options: z.array(z.string().min(1).max(500)).min(2).max(8),
    /** Zero-based indexes of every correct option. */
    answer: z.array(z.number().int().min(0)).min(1),
  }),
  z.object({
    ...questionBase,
    type: z.literal('open'),
    /** Reference answer the site's grader compares the learner's answer with. */
    answer: z.string().min(1).max(2000),
  }),
])
export type Question = z.infer<typeof questionSchema>

export const quizSchema = z
  .object({ questions: z.array(questionSchema).min(1).max(20) })
  .superRefine((quiz, ctx) => {
    const seen = new Set<string>()
    quiz.questions.forEach((q, i) => {
      if (seen.has(q.id)) {
        ctx.addIssue({ code: 'custom', path: ['questions', i, 'id'], message: `duplicate question id "${q.id}"` })
      }
      seen.add(q.id)
      if (q.type === 'single' && q.answer >= q.options.length) {
        ctx.addIssue({ code: 'custom', path: ['questions', i, 'answer'], message: 'answer index is out of range' })
      }
      if (q.type === 'multi') {
        if (q.answer.some((a) => a >= q.options.length)) {
          ctx.addIssue({ code: 'custom', path: ['questions', i, 'answer'], message: 'answer index is out of range' })
        }
        if (new Set(q.answer).size !== q.answer.length) {
          ctx.addIssue({ code: 'custom', path: ['questions', i, 'answer'], message: 'answer indexes must be unique' })
        }
      }
    })
  })
export type Quiz = z.infer<typeof quizSchema>

// ---------------------------------------------------------------------------
// Files that may travel with a lesson
// ---------------------------------------------------------------------------

export const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.html': 'text/html',
}
export const MAX_FILE_BYTES = 20 * 1024 * 1024
export const MAX_LESSON_BYTES = 50 * 1024 * 1024

/** `assets/...` for media, `html/...` for interactive pages. No nesting tricks, no dotfiles. */
export const lessonFilePathSchema = z
  .string()
  .max(200)
  .regex(/^(assets|html)\/[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/, 'must be under assets/ or html/')
  .refine((p) => !p.split('/').some((s) => s.startsWith('.')), 'dotfiles and ".." are not allowed')

export const lessonFileSchema = z.object({
  path: lessonFilePathSchema,
  sha256: sha256Schema,
  size: z.number().int().min(0).max(MAX_FILE_BYTES),
  contentType: z.string(),
})
export type LessonFile = z.infer<typeof lessonFileSchema>

// ---------------------------------------------------------------------------
// HTTP API payloads (CLI <-> site), see docs/SPEC.md
// ---------------------------------------------------------------------------

export const projectUpsertSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(500).default(''),
  language: z.string().min(2).max(10).default('tr'),
})
export type ProjectUpsert = z.infer<typeof projectUpsertSchema>

/** The `manifest` part of `POST .../lessons/:lesson/versions`. */
export const lessonManifestSchema = z.object({
  formatVersion: z.literal(FORMAT_VERSION),
  contentHash: sha256Schema,
  frontmatter: lessonFrontmatterSchema,
  /** Markdown body of lesson.md, without the frontmatter block. */
  body: z.string().min(1).max(200_000),
  quiz: quizSchema.nullable(),
  files: z.array(lessonFileSchema).max(100),
  /** Optional one-line note about what changed in this version. */
  changeNote: z.string().max(300).optional(),
})
export type LessonManifest = z.infer<typeof lessonManifestSchema>

export interface MeResponse {
  user: { id: string; email: string }
  key: { name: string; prefix: string }
}

export interface PushLessonResponse {
  /** False when `contentHash` equals the latest version: nothing was stored. */
  created: boolean
  version: number
  url: string
}

export interface RemoteLesson {
  slug: string
  title: string
  version: number
  contentHash: string
  updatedAt: string
  status: 'unread' | 'reading' | 'done'
  openFeedback: number
}
export interface ListLessonsResponse {
  lessons: RemoteLesson[]
}

export const FEEDBACK_KINDS = ['confused', 'note', 'request', 'quiz_miss'] as const
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]

export interface FeedbackItem {
  id: string
  lesson: string
  /** Lesson version the learner was reading. */
  version: number
  /**
   * confused: "I did not understand this part". note: free comment.
   * request: "explain more / add an example". quiz_miss: a question answered wrong repeatedly.
   */
  kind: FeedbackKind
  /** Text the learner selected in the lesson, if any. */
  quote: string | null
  comment: string | null
  createdAt: string
  resolvedAt: string | null
}
export interface ListFeedbackResponse {
  feedback: FeedbackItem[]
}

export interface ApiError {
  error: { code: string; message: string; issues?: { path: string; message: string }[] }
}
