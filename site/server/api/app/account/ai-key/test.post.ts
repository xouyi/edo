import { keyStore, storageSecret, testStoredKey, verifyKey } from '../../../../utils/aikey'
import { limitOr429 } from '../../../../utils/authpublic'
// "Test key": decrypts the stored key and checks it with Anthropic (a free call). Says whether it works; never returns it.
const perUser = createRateLimiter(6, 10 * 60_000)

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  limitOr429(event, perUser, user.id)
  return testStoredKey({ userId: user.id, secret: storageSecret(), store: keyStore(), verify: verifyKey })
})
