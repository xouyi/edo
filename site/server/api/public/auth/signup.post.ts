import { normalizeEmail, passwordProblem } from '../../../../shared/utils/password'
import { anonClient, clientIp, isRateLimitError, limitOr429, requireOpenSignup } from '../../../utils/authpublic'
import { captchaTokenOf, CAPTCHA_FAILED_MESSAGE, isCaptchaError } from '../../../../shared/utils/captcha'
import { z } from 'zod'

// Sign-up goes through the server (not straight from the browser) so that closed mode can refuse it, the rate limits
// apply, and the password rule is checked in one place. Supabase still does the real work: it stores the account and sends
// the confirmation e-mail (through the Send Email hook and Resend: see README, "E-mail with Resend").
const perIp = createRateLimiter(8, 60 * 60_000)
const perEmail = createRateLimiter(4, 60 * 60_000)
const body = z.object({ email: z.string(), password: z.string(), agree: z.literal(true), captchaToken: z.unknown() })

export default defineEventHandler(async (event) => {
  requireOpenSignup()
  setResponseHeader(event, 'Cache-Control', 'no-store')
  limitOr429(event, perIp, clientIp(event))
  const parsed = body.safeParse(await readBody(event).catch(() => undefined))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Accept the Terms and the Privacy notice to continue.', data: { code: 'invalid' } })
  const email = normalizeEmail(parsed.data.email)
  if (!email) throw createError({ statusCode: 400, statusMessage: 'Enter a valid e-mail address.', data: { code: 'invalid_email' } })
  const problem = passwordProblem(parsed.data.password)
  if (problem) throw createError({ statusCode: 400, statusMessage: problem, data: { code: 'weak_password' } })
  limitOr429(event, perEmail, email)

  const { error } = await anonClient().auth.signUp({ email, password: parsed.data.password, options: { captchaToken: captchaTokenOf(parsed.data.captchaToken) } })
  if (error) {
    const e = error as { code?: string; status?: number; message?: string }
    if (isCaptchaError(e)) throw createError({ statusCode: 400, statusMessage: CAPTCHA_FAILED_MESSAGE, data: { code: 'captcha_failed' } })
    if (isRateLimitError(e)) throw createError({ statusCode: 429, statusMessage: e.message || 'Too many e-mails were sent. Try again later.', data: { code: 'rate_limited' } })
    if (e.code === 'weak_password') throw createError({ statusCode: 400, statusMessage: e.message || 'This password is too weak.', data: { code: 'weak_password' } })
    // Only what Supabase itself reveals (with e-mail confirmation on, it answers an existing address like a new one).
    if (e.code === 'user_already_exists' || e.code === 'email_exists') throw createError({ statusCode: 409, statusMessage: 'This address may already have an account. Try signing in, or reset your password.', data: { code: 'exists' } })
    if (e.code === 'signup_disabled') throw createError({ statusCode: 403, statusMessage: 'Sign-ups are switched off in the auth provider.', data: { code: 'signup_disabled' } })
    console.error('[auth] sign-up failed:', e.code ?? '', e.status ?? '')
    throw createError({ statusCode: 502, statusMessage: 'Could not create the account right now. Try again in a moment.', data: { code: 'failed' } })
  }
  return { ok: true }
})
