import { normalizeEmail } from '../../../../shared/utils/password'
import { captchaTokenOf, CAPTCHA_FAILED_MESSAGE, isCaptchaError } from '../../../../shared/utils/captcha'
import { anonClient, clientIp, limitOr429 } from '../../../utils/authpublic'
// "Forgot password": asks Supabase to e-mail a recovery link. The answer is always the same, whether the address has an
// account or not (Supabase's own per-address limits would give it away, so its errors are swallowed and only logged).
const perIp = createRateLimiter(8, 60 * 60_000)
const perEmail = createRateLimiter(4, 60 * 60_000)

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  limitOr429(event, perIp, clientIp(event))
  const input = (await readBody(event).catch(() => undefined)) as { email?: unknown; captchaToken?: unknown } | undefined
  const email = normalizeEmail(input?.email)
  if (email) {
    // Over the per-address limit the request is dropped silently, with the same answer.
    if (perEmail(email).ok) {
      const { error } = await anonClient().auth.resetPasswordForEmail(email, { captchaToken: captchaTokenOf(input?.captchaToken) })
      // Says nothing about the address, so it can be shown.
      if (isCaptchaError(error as never)) throw createError({ statusCode: 400, statusMessage: CAPTCHA_FAILED_MESSAGE, data: { code: 'captcha_failed' } })
      if (error) console.error('[auth] recovery request failed:', (error as { code?: string }).code ?? '')
    }
  }
  return { ok: true }
})
