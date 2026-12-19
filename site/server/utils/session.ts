import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server'
import { decideAccess, parseSignupMode, type AccessDecision, type SignupMode } from '../../shared/utils/access'
import { accountStatus } from './accounts'

export interface SessionUser {
  id: string
  email: string
  /** The e-mail is in `EDO_ALLOWED_EMAILS`: this account may use the server's Claude key (and, in `closed` mode, is the only kind that may sign in). */
  owner: boolean
  /** Queries against the `edo` schema with the user's JWT, so RLS applies. */
  db: ReturnType<SupabaseClient['schema']>
  /** Storage API of the same user-scoped client (the storage schema is separate from `edo`). */
  storage: SupabaseClient['storage']
}

export const DB_SCHEMA = 'edo'

export type SessionState = { user: SessionUser } | { denied: 'anonymous' | 'not-allowed' | 'unconfirmed' }

/** `EDO_SIGNUP` from the server environment: `closed` or `open` (default; unset or any other value means open). */
export function currentSignupMode(): SignupMode {
  return parseSignupMode(process.env.EDO_SIGNUP ?? useRuntimeConfig().edoSignup)
}

/** Applies the access rule with the current environment. `confirmed` must be what the account lookup said. */
export function accessFor(email: string | null | undefined, confirmed: boolean | null | undefined): AccessDecision {
  return decideAccess({ mode: currentSignupMode(), allowList: currentAllowList(), email, confirmed })
}

export function currentAllowList(): string[] {
  return parseAllowList(process.env.EDO_ALLOWED_EMAILS ?? useRuntimeConfig().edoAllowedEmails)
}

async function userState(event: H3Event, id: string, email: string, owner: boolean): Promise<SessionState> {
  // The module's server client ignores `clientOptions.db`, so the schema is chosen here, once, for every query.
  const client = (await serverSupabaseClient(event)) as SupabaseClient
  return { user: { id, email, owner, db: client.schema(DB_SCHEMA), storage: client.storage } }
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
      const claimed = typeof claims.email === 'string' ? claims.email : ''
      // Cheap first: the mode and the allow-list need no lookup (an unknown address in closed mode costs nothing).
      const first = accessFor(claimed, true)
      if (!first.allowed) state = { denied: 'not-allowed' }
      else {
        // The JWT does not say whether the e-mail is confirmed or the account still exists: ask (cached for a minute).
        const account = await accountStatus(claims.sub)
        const d = account ? accessFor(account.email, account.confirmed) : null
        if (!account || !d) state = { denied: 'not-allowed' }
        else if (d.allowed) state = await userState(event, claims.sub, account.email ?? claimed, d.owner)
        else state = { denied: d.reason === 'unconfirmed' ? 'unconfirmed' : 'not-allowed' }
      }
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
