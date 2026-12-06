import type { H3Event } from 'h3'

const limiter = createRateLimiter(120, 60_000)
const TOUCH_EVERY_MS = 60_000
const emailCache = new Map<string, { email: string; until: number }>()

async function ownerEmail(userId: string): Promise<string | null> {
  const hit = emailCache.get(userId)
  if (hit && hit.until > Date.now()) return hit.email
  const { data, error } = await serviceClient().auth.admin.getUserById(userId)
  const email = error ? null : (data.user?.email ?? null)
  if (email) emailCache.set(userId, { email, until: Date.now() + 5 * 60_000 })
  return email
}

/** Authenticates `Authorization: Bearer edo_...` and returns the key's owner. Throws HttpProblem. */
export async function authenticateApiKey(event: H3Event): Promise<ApiAuth> {
  const key = parseBearer(getRequestHeader(event, 'authorization'))
  if (!key) throw new HttpProblem(401, 'unauthorized', 'missing or malformed API key')
  const hash = hashApiKey(key)

  const db = serviceClient()
  const { data, error } = await db
    .from('api_keys')
    .select('id, user_id, name, prefix, key_hash, last_used_at')
    .eq('key_hash', hash)
    .is('revoked_at', null)
    .maybeSingle()
  if (error) throw error
  if (!data || !safeEqualHex(data.key_hash, hash)) throw new HttpProblem(401, 'unauthorized', 'invalid or revoked API key')

  const rl = limiter(data.id)
  if (!rl.ok) {
    setResponseHeader(event, 'Retry-After', rl.retryAfterSec)
    throw new HttpProblem(429, 'rate_limited', `too many requests, retry in ${rl.retryAfterSec}s`)
  }

  const last = data.last_used_at ? Date.parse(data.last_used_at) : 0
  if (Date.now() - last > TOUCH_EVERY_MS) {
    await db.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', data.id)
  }

  const email = await ownerEmail(data.user_id)
  if (!email) throw new HttpProblem(401, 'unauthorized', 'key owner not found')
  if (!isAllowedEmail(email, currentAllowList())) {
    throw new HttpProblem(403, 'forbidden', 'key owner is not on the allow-list')
  }
  return { userId: data.user_id, email, keyId: data.id, keyName: data.name, keyPrefix: data.prefix }
}
