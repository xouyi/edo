import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server'

export interface SessionUser {
  id: string
  email: string
  /** Queries against the `edo` schema with the user's JWT, so RLS applies. */
  db: ReturnType<SupabaseClient['schema']>
  /** Storage API of the same user-scoped client (the storage schema is separate from `edo`). */
  storage: SupabaseClient['storage']
}

export const DB_SCHEMA = 'edo'

export type SessionState = { user: SessionUser } | { denied: 'anonymous' | 'not-allowed' }

export function currentAllowList(): string[] {
  return parseAllowList(process.env.EDO_ALLOWED_EMAILS ?? useRuntimeConfig().edoAllowedEmails)
}

async function userState(event: H3Event, id: string, email: string): Promise<SessionState> {
  // The module's server client ignores `clientOptions.db`, so the schema is chosen here, once, for every query.
  const client = (await serverSupabaseClient(event)) as SupabaseClient
  return { user: { id, email, db: client.schema(DB_SCHEMA), storage: client.storage } }
}

/** Resolves the Supabase session and applies the allow-list. Cached per request. */
export async function resolveSession(event: H3Event): Promise<SessionState> {
  const cached = event.context.edoSession as SessionState | undefined
  if (cached) return cached
  // Design without Supabase (dev only, see dev/fixture). `import.meta.dev` is a build-time constant: this branch is removed from production builds.
  if (import.meta.dev && process.env.EDO_FIXTURE === '1') {
    const { installFixture } = await import('../../dev/fixture')
    return (event.context.edoSession = installFixture().session() as unknown as SessionState)
  }
  let state: SessionState = { denied: 'anonymous' }
  try {
    const claims = await serverSupabaseUser(event)
    if (claims?.sub) {
      const email = typeof claims.email === 'string' ? claims.email : ''
      state = isAllowedEmail(email, currentAllowList())
        ? await userState(event, claims.sub, email)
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
