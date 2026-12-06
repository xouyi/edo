import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server'

export interface SessionUser {
  id: string
  email: string
  /** Client that carries the user's JWT, so RLS applies. */
  db: SupabaseClient
}

export type SessionState = { user: SessionUser } | { denied: 'anonymous' | 'not-allowed' }

export function currentAllowList(): string[] {
  return parseAllowList(process.env.EDO_ALLOWED_EMAILS ?? useRuntimeConfig().edoAllowedEmails)
}

/** Resolves the Supabase session and applies the allow-list. Cached per request. */
export async function resolveSession(event: H3Event): Promise<SessionState> {
  const cached = event.context.edoSession as SessionState | undefined
  if (cached) return cached
  let state: SessionState = { denied: 'anonymous' }
  try {
    const claims = await serverSupabaseUser(event)
    if (claims?.sub) {
      const email = typeof claims.email === 'string' ? claims.email : ''
      state = isAllowedEmail(email, currentAllowList())
        ? { user: { id: claims.sub, email, db: (await serverSupabaseClient(event)) as SupabaseClient } }
        : { denied: 'not-allowed' }
    }
  } catch {
    state = { denied: 'anonymous' }
  }
  event.context.edoSession = state
  return state
}

/** For route handlers: the middleware has already rejected anonymous requests, this narrows the type. */
export async function requireUser(event: H3Event): Promise<SessionUser> {
  const s = await resolveSession(event)
  if ('denied' in s) throw createError({ statusCode: s.denied === 'anonymous' ? 401 : 403, statusMessage: 'Unauthorized' })
  return s.user
}
