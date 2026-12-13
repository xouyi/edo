import type { ApiError } from '@edo/format'
import type { H3Event } from 'h3'
import { ZodError } from 'zod'

/** Thrown inside v1 handlers; rendered as an `ApiError` body. */
export class HttpProblem extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public issues?: { path: string; message: string }[],
  ) {
    super(message)
  }
}

export function zodIssues(e: ZodError): { path: string; message: string }[] {
  return e.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
}

export function problemBody(p: HttpProblem): ApiError {
  return { error: { code: p.code, message: p.message, ...(p.issues ? { issues: p.issues } : {}) } }
}

export function sendProblem(event: H3Event, p: HttpProblem) {
  setResponseStatus(event, p.status)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return problemBody(p)
}

/** Parses with a zod schema or throws a 400 `HttpProblem` carrying the issues. */
export function parseWith<T>(schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: ZodError } }, value: unknown, code = 'invalid_request'): T {
  const r = schema.safeParse(value)
  if (!r.success) throw new HttpProblem(400, code, 'validation failed', zodIssues(r.error))
  return r.data
}

/** Wraps a v1 handler: `ApiError` bodies for known problems, a generic 500 for the rest (never leaks details). */
export function defineApiHandler<T>(fn: (event: H3Event, auth: ApiAuth) => Promise<T> | T) {
  return defineEventHandler(async (event) => {
    try {
      const auth = event.context.apiAuth as ApiAuth | undefined
      if (!auth) throw new HttpProblem(401, 'unauthorized', 'missing or invalid API key')
      setResponseHeader(event, 'Cache-Control', 'no-store')
      return await fn(event, auth)
    } catch (e) {
      if (e instanceof HttpProblem) return sendProblem(event, e)
      if (e instanceof QuotaError) return sendProblem(event, new HttpProblem(e.status, e.code, e.message))
      if (e instanceof PushError) return sendProblem(event, new HttpProblem(e.status, e.code, e.message, e.issues))
      console.error('[api/v1] unexpected error:', (e as Error)?.message)
      return sendProblem(event, new HttpProblem(500, 'internal_error', 'internal error'))
    }
  })
}

export interface ApiAuth {
  userId: string
  email: string
  keyId: string
  keyName: string
  keyPrefix: string
  /** The key's owner is an owner account (exempt from quotas). */
  owner: boolean
}
