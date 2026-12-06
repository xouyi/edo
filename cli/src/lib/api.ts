import type {
  ApiError,
  FeedbackItem,
  ListFeedbackResponse,
  ListLessonsResponse,
  MeResponse,
  ProjectUpsert,
  PushLessonResponse,
  RemoteLesson,
} from '@edo/format'
import { CliError } from './errors.ts'
import type { Credentials } from './global.ts'

export class ApiFailure extends CliError {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]'])

/** Normalises the site URL; the key must not travel over plain http except to this machine. */
export function normalizeSite(site: string): string {
  let u: URL
  try {
    u = new URL(site)
  } catch {
    throw new CliError(`"${site}" is not a valid URL`)
  }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL.has(u.hostname))) {
    throw new CliError('the site URL must be https (http is only allowed for localhost)')
  }
  return u.origin + u.pathname.replace(/\/+$/, '')
}

export class Api {
  private base: string
  constructor(private creds: Credentials) {
    this.base = normalizeSite(creds.site) + '/api/v1'
  }

  private async request<T>(method: string, path: string, body?: { json?: unknown; form?: FormData }, timeoutMs = 30_000): Promise<T> {
    const headers: Record<string, string> = { Authorization: `Bearer ${this.creds.key}` }
    if (body?.json !== undefined) headers['Content-Type'] = 'application/json'
    let res: Response
    try {
      res = await fetch(this.base + path, {
        method,
        headers,
        body: body?.form ?? (body?.json !== undefined ? JSON.stringify(body.json) : undefined),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (e) {
      throw new CliError(`cannot reach ${this.base}: ${(e as Error).message}`)
    }
    if (res.ok) return (await res.json()) as T
    const err = (await res.json().catch(() => null)) as ApiError | null
    let message = err?.error?.message ?? `${res.status} ${res.statusText}`
    for (const i of err?.error?.issues ?? []) message += `\n  ${i.path} ${i.message}`
    if (res.status === 401) message = 'the site rejected the API key: run "edo login" again'
    throw new ApiFailure(message, res.status)
  }

  me = () => this.request<MeResponse>('GET', '/me')
  upsertProject = (slug: string, data: ProjectUpsert) => this.request<{ slug: string }>('PUT', `/projects/${encodeURIComponent(slug)}`, { json: data })
  /** An unknown project simply has no lessons yet. */
  listLessons = async (project: string): Promise<RemoteLesson[]> => {
    try {
      return (await this.request<ListLessonsResponse>('GET', `/projects/${encodeURIComponent(project)}/lessons`)).lessons
    } catch (e) {
      if (e instanceof ApiFailure && e.status === 404) return []
      throw e
    }
  }
  pushLesson = (project: string, lesson: string, form: FormData) =>
    this.request<PushLessonResponse>('POST', `/projects/${encodeURIComponent(project)}/lessons/${encodeURIComponent(lesson)}/versions`, { form }, 300_000)
  listFeedback = async (project: string): Promise<FeedbackItem[]> =>
    (await this.request<ListFeedbackResponse>('GET', `/projects/${encodeURIComponent(project)}/feedback?status=open`)).feedback
  resolveFeedback = (id: string) => this.request<{ ok: true }>('POST', `/feedback/${encodeURIComponent(id)}/resolve`)
}
