import { normalizeEmail } from '../../../../shared/utils/password'
import { anonClient, clientIp, limitOr429 } from '../../../utils/authpublic'
// "Forgot password": asks Supabase to e-mail a recovery link. The answer is always the same, whether the address has an
// account or not (Supabase's own per-address limits would give it away, so its errors are swallowed and only logged).
const perIp = createRateLimiter(8, 60 * 60_000)
const perEmail = createRateLimiter(4, 60 * 60_000)

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  limitOr429(event, perIp, clientIp(event))
  const email = normalizeEmail(((await readBody(event).catch(() => undefined)) as { email?: unknown } | undefined)?.email)
  if (email) {
    // Over the per-address limit the request is dropped silently, with the same answer.
    if (perEmail(email).ok) {
      const { error } = await anonClient().auth.resetPasswordForEmail(email)
      if (error) console.error('[auth] recovery request failed:', (error as { code?: string }).code ?? '')
    }
  }
  return { ok: true }
})
