import { KeyError, keyStore, saveKey, storageSecret, verifyKey } from '../../../utils/aikey'
import { clientIp, limitOr429 } from '../../../utils/authpublic'
import { z } from 'zod'

// Saves the account's own Claude API key: checked for format, verified with a call that costs nothing, encrypted, stored.
// The key is never logged and never returned.
const perUser = createRateLimiter(10, 60 * 60_000)
const perIp = createRateLimiter(30, 60 * 60_000)

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  limitOr429(event, perUser, user.id)
  limitOr429(event, perIp, clientIp(event))
  const { key } = await readJson(event, z.object({ key: z.string().trim().max(400) }))
  try {
    const r = await saveKey({ userId: user.id, key, secret: storageSecret(), store: keyStore(), verify: verifyKey })
    return { hasKey: true, last4: r.last4, addedAt: r.addedAt }
  } catch (e) {
    if (e instanceof KeyError) throw createError({ statusCode: e.status, statusMessage: e.message, data: { code: e.code } })
    throw e
  }
})
