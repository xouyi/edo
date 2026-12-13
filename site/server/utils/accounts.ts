// What the site needs to know about an account beyond its JWT: the current e-mail, whether it is confirmed, whether
// it still exists. One admin lookup per user and minute (the service role; read-only, scoped to the id asked for).
const TTL_MS = 60_000
const MAX_ENTRIES = 5_000
export interface AccountStatus { email: string | null; confirmed: boolean }
const cache = new Map<string, { status: AccountStatus | null; until: number }>()

/** The account's state, `null` when it does not exist (deleted) or is banned. Throws when Supabase cannot be reached. */
export async function accountStatus(userId: string): Promise<AccountStatus | null> {
  const hit = cache.get(userId)
  if (hit && hit.until > Date.now()) return hit.status
  const { data, error } = await serviceClient().auth.admin.getUserById(userId)
  let status: AccountStatus | null = null
  if (error) {
    // 404 / user_not_found: the account is gone. Anything else is an outage: do not cache, let the caller fail closed.
    const code = (error as { code?: string; status?: number }).code
    if ((error as { status?: number }).status !== 404 && code !== 'user_not_found') throw error
  } else if (data.user) {
    const u = data.user as { email?: string | null; email_confirmed_at?: string | null; confirmed_at?: string | null; banned_until?: string | null }
    const banned = u.banned_until ? Date.parse(u.banned_until) > Date.now() : false
    if (!banned) status = { email: u.email ?? null, confirmed: Boolean(u.email_confirmed_at ?? u.confirmed_at) }
  }
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string)
  cache.set(userId, { status, until: Date.now() + TTL_MS })
  return status
}

/** Drops the cached state of a deleted account, so it stops working at once instead of after the TTL. */
export function forgetAccount(userId: string) {
  cache.delete(userId)
}
