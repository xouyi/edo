import Anthropic from '@anthropic-ai/sdk'
import type { H3Event } from 'h3'
import type { Question } from '@edo/format'
import { AiError, DEFAULT_MODEL, type ClaudeClient } from './ai'
import { createRateLimiter } from './ratelimit'

let cached: { key: string; client: Anthropic } | undefined

/** Key and model come from the server environment only; runtimeConfig here is private (never `public`). */
export function claudeSetup(): { client: ClaudeClient; model: string } | null {
  const cfg = useRuntimeConfig()
  const key = (process.env.ANTHROPIC_API_KEY || cfg.anthropicApiKey || '').trim()
  if (!key) return null
  if (cached?.key !== key) cached = { key, client: new Anthropic({ apiKey: key, maxRetries: 1, timeout: 60_000 }) }
  return { client: cached.client, model: (process.env.EDO_CLAUDE_MODEL || cfg.edoClaudeModel || DEFAULT_MODEL).trim() }
}

export function aiEnabled(): boolean {
  return claudeSetup() !== null
}

export function requireClaude() {
  const s = claudeSetup()
  if (!s) throw createError({ statusCode: 503, statusMessage: 'ai not configured', data: { code: 'ai_not_configured' } })
  return s
}

const chatLimiter = createRateLimiter(20, 10 * 60_000)
const aiLimiter = createRateLimiter(60, 10 * 60_000)

/** Per-user limits so a bug or a stuck tab cannot burn credit. Chat is stricter than grading. */
export function enforceAiLimit(event: H3Event, userId: string, kind: 'chat' | 'ai') {
  const r = (kind === 'chat' ? chatLimiter : aiLimiter)(userId)
  if (r.ok) return
  setResponseHeader(event, 'Retry-After', r.retryAfterSec)
  throw createError({ statusCode: 429, statusMessage: 'too many ai requests', data: { code: 'rate_limited', retryAfterSec: r.retryAfterSec } })
}

/** Maps a failed Claude call to a response error without leaking details or message contents. */
export function aiFailure(e: unknown): never {
  if (e instanceof AiError) {
    throw createError({ statusCode: 502, statusMessage: 'ai unavailable', data: { code: e.kind === 'refused' ? 'ai_refused' : 'ai_failed' } })
  }
  console.error('[ai] call failed:', (e as { status?: number })?.status ?? '', (e as Error)?.name)
  throw createError({ statusCode: 502, statusMessage: 'ai unavailable', data: { code: 'ai_failed' } })
}

// Practice questions are never stored in the database. The server remembers them briefly so the
// answers do not have to travel to the browser before the learner answers.
const practice = new Map<string, { userId: string; question: Question; expires: number }>()
const PRACTICE_TTL_MS = 60 * 60_000

export function rememberPractice(userId: string, question: Question): string {
  const now = Date.now()
  if (practice.size > 500) for (const [k, v] of practice) if (v.expires < now) practice.delete(k)
  const id = crypto.randomUUID()
  practice.set(id, { userId, question, expires: now + PRACTICE_TTL_MS })
  return id
}

export function recallPractice(userId: string, id: string): Question | null {
  const p = practice.get(id)
  return p && p.userId === userId && p.expires > Date.now() ? p.question : null
}

/** For answer grading: the Claude setup when configured and under the limit, else null (callers fall back to self-grading). */
export function graderFor(userId: string): { client: ClaudeClient; model: string } | null {
  const s = claudeSetup()
  if (!s) return null
  return (aiLimiter(userId).ok) ? s : null
}
