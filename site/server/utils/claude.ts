import Anthropic from '@anthropic-ai/sdk'
import type { H3Event } from 'h3'
import type { Question } from '@edo/format'
import { AiError, DEFAULT_MODEL, type ClaudeClient } from './ai'
import { createRateLimiter } from './ratelimit'

let cached: { key: string; client: Anthropic } | undefined

/** Key and model come from the server environment only; runtimeConfig here is private (never `public`). */
export function claudeSetup(): { client: ClaudeClient; model: string } | null {
  // Dev only (removed from production builds): canned answers for `EDO_FIXTURE=1 bun run dev`.
  // With EDO_FIXTURE_NO_AI=1 as well, the site behaves as if no API key were set (the notice and the self-grading fallback can be seen).
  if (import.meta.dev && process.env.EDO_FIXTURE === '1') return process.env.EDO_FIXTURE_NO_AI === '1' ? null : (globalThis as unknown as { __edoFixtureApi: { claude(): { client: ClaudeClient; model: string } } }).__edoFixtureApi.claude()
  const cfg = useRuntimeConfig()
  const key = (process.env.ANTHROPIC_API_KEY || cfg.anthropicApiKey || '').trim()
  if (!key) return null
  if (cached?.key !== key) cached = { key, client: new Anthropic({ apiKey: key, maxRetries: 1, timeout: 60_000 }) }
  return { client: cached.client, model: (process.env.EDO_CLAUDE_MODEL || cfg.edoClaudeModel || DEFAULT_MODEL).trim() }
}

/** Anthropic's server-side web search for the tutor. Off unless EDO_TUTOR_WEB_SEARCH=1 (it bills per search on top of tokens). */
export function tutorWebSearch(): boolean {
  return (process.env.EDO_TUTOR_WEB_SEARCH || '').trim() === '1'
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

// Practice questions are never stored. The question (with its answer) travels to the browser sealed inside an
// opaque AES-256-GCM token that only this server can open, bound to the user and an expiry, so the answers stay
// unreadable until answered and no server memory is needed (serverless instances do not share any).
const PRACTICE_TTL_MS = 60 * 60_000
const PRACTICE_PURPOSE = 'practice'

/** `EDO_SECRET` from the server environment (>= 32 characters). Throws a clear 503 when it is missing. */
export function edoSecret(): string {
  if (import.meta.dev && process.env.EDO_FIXTURE === '1') return (globalThis as unknown as { __edoFixtureApi: { secret: string } }).__edoFixtureApi.secret
  const s = (process.env.EDO_SECRET || useRuntimeConfig().edoSecret || '').trim()
  if (s.length < 32) {
    throw createError({
      statusCode: 503,
      statusMessage: 'EDO_SECRET is not set (at least 32 characters); practice questions need it',
      data: { code: 'secret_not_configured' },
    })
  }
  return s
}

export function sealPractice(userId: string, question: Question): string {
  return sealToken(edoSecret(), PRACTICE_PURPOSE, userId, question, PRACTICE_TTL_MS)
}

export function openPractice(userId: string, token: string): Question | null {
  return openToken<Question>(edoSecret(), PRACTICE_PURPOSE, userId, token)
}

/** For answer grading: the Claude setup when configured and under the limit, else null (callers fall back to self-grading). */
export function graderFor(userId: string): { client: ClaudeClient; model: string } | null {
  const s = claudeSetup()
  if (!s) return null
  return (aiLimiter(userId).ok) ? s : null
}
