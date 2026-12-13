import type { H3Event } from 'h3'
import { slugSchema } from '@edo/format'
import { z } from 'zod'

export function appSlug(event: H3Event, name: string): string {
  const r = slugSchema.safeParse(getRouterParam(event, name))
  if (!r.success) throw createError({ statusCode: 400, statusMessage: `invalid ${name}` })
  return r.data
}

export async function readJson<T>(event: H3Event, schema: z.ZodType<T, z.ZodTypeDef, unknown>): Promise<T> {
  const body = await readBody(event).catch(() => undefined)
  const r = schema.safeParse(body)
  if (!r.success) {
    throw createError({ statusCode: 400, statusMessage: 'invalid body', data: { issues: zodIssues(r.error) } })
  }
  return r.data
}

/** Turns a quota refusal into the HTTP error the browser shows (413, message in statusMessage); other errors pass through. */
export async function asHttp<T>(work: Promise<T>): Promise<T> {
  try {
    return await work
  } catch (e) {
    if (e instanceof QuotaError) throw createError({ statusCode: e.status, statusMessage: e.message, data: { code: e.code } })
    throw e
  }
}

/** Loads project + lesson through the user's RLS-scoped client; 404 when either is not theirs. */
export async function loadLesson(event: H3Event, user: SessionUser) {
  const projectSlug = appSlug(event, 'project')
  const lessonSlug = appSlug(event, 'lesson')
  const { data: project, error } = await user.db.from('projects').select('*').eq('slug', projectSlug).maybeSingle()
  if (error) throw error
  if (!project) throw createError({ statusCode: 404, statusMessage: 'not found' })
  const { data: lesson, error: le } = await user.db.from('lessons').select('*').eq('project_id', project.id).eq('slug', lessonSlug).maybeSingle()
  if (le) throw le
  if (!lesson) throw createError({ statusCode: 404, statusMessage: 'not found' })
  return { project, lesson }
}

export const versionNumber = z.coerce.number().int().min(1)
