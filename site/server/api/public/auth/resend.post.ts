import { normalizeEmail } from '../../../../shared/utils/password'
import { anonClient, clientIp, isRateLimitError, limitOr429, requireOpenSignup } from '../../../utils/authpublic'
// "Send the confirmation e-mail again" for a sign-up that is waiting for its link. Open mode only.
const perIp = createRateLimiter(8, 60 * 60_000)
const perEmail = createRateLimiter(4, 60 * 60_000)

export default defineEventHandler(async (event) => {
  requireOpenSignup()
  setResponseHeader(event, 'Cache-Control', 'no-store')
  limitOr429(event, perIp, clientIp(event))
  const email = normalizeEmail(((await readBody(event).catch(() => undefined)) as { email?: unknown } | undefined)?.email)
  if (!email) throw createError({ statusCode: 400, statusMessage: 'Enter a valid e-mail address.', data: { code: 'invalid_email' } })
  limitOr429(event, perEmail, email)
  const { error } = await anonClient().auth.resend({ type: 'signup', email })
  // Supabase's own limit (one e-mail per address per minute, a project-wide hourly cap) is shown as it is; everything else looks like success.
  if (error && isRateLimitError(error as never)) {
    throw createError({ statusCode: 429, statusMessage: (error as Error).message || 'Too many e-mails were sent. Try again later.', data: { code: 'rate_limited' } })
  }
  if (error) console.error('[auth] resend failed:', (error as { code?: string }).code ?? '')
  return { ok: true }
})
