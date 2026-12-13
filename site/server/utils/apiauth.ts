import { accessFor } from './session'
import { accountStatus } from './accounts'
import type { H3Event } from 'h3'

const limiter = createRateLimiter(120, 60_000)
// Throttles unknown or garbage keys per client IP before they cost a database lookup.
const ipLimiter = createRateLimiter(300, 60_000)
const TOUCH_EVERY_MS = 60_000

/** Authenticates `Authorization: Bearer edo_...` and returns the key's owner. Throws HttpProblem. */
export async function authenticateApiKey(event: H3Event): Promise<ApiAuth> {
  const key = parseBearer(getRequestHeader(event, 'authorization'))
  if (!key) throw new HttpProblem(401, 'unauthorized', 'missing or malformed API key')
  const ip = ipLimiter(clientIp(event))
  if (!ip.ok) {
    setResponseHeader(event, 'Retry-After', ip.retryAfterSec)
    throw new HttpProblem(429, 'rate_limited', `too many requests, retry in ${ip.retryAfterSec}s`)
  }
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

  // The key's owner must still pass the same rule as a browser session (mode, allow-list, confirmed e-mail, account exists).
  const account = await accountStatus(data.user_id)
  if (!account?.email) throw new HttpProblem(401, 'unauthorized', 'key owner not found')
  const access = accessFor(account.email, account.confirmed)
  if (!access.allowed) {
    throw new HttpProblem(403, 'forbidden', access.reason === 'unconfirmed' ? 'key owner has not confirmed their e-mail address' : 'key owner is not on the allow-list')
  }
  const email = account.email
  return { userId: data.user_id, email, keyId: data.id, keyName: data.name, keyPrefix: data.prefix, owner: access.owner }
}
