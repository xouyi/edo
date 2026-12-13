import { z } from 'zod'
import { forgetAccount } from '../../../utils/accounts'
import { removeUserFiles } from '../../../utils/accountdelete'
import { anonClient, limitOr429 } from '../../../utils/authpublic'
import { CAPTCHA_FAILED_MESSAGE, captchaTokenOf, isCaptchaError } from '../../../../shared/utils/captcha'

// Deletes the signed-in account: password check, then its Storage files, then the auth user (every table in `edo` cascades
// from auth.users, API keys and the stored Claude key included). Storage goes first: if it fails the account stays and
// the request can be repeated. The password and the e-mail are never logged.
const perUser = createRateLimiter(5, 15 * 60_000)

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  limitOr429(event, perUser, user.id)
  const { password, captchaToken } = await readJson(event, z.object({ password: z.string().min(1).max(200), captchaToken: z.string().max(2048).optional() }))

  // Dev only (removed from production builds): the sample user is not really deleted.
  if (import.meta.dev && process.env.EDO_FIXTURE === '1') return { deleted: true }

  // Not 401/403: the client treats those as "session gone" and signs out.
  const re = await anonClient().auth.signInWithPassword({ email: user.email, password, options: { captchaToken: captchaTokenOf(captchaToken) } })
  if (re.error) {
    const e = re.error as { status?: number; code?: string }
    // With CAPTCHA on in Supabase a password sign-in needs a token; this must not read as "wrong password".
    if (isCaptchaError(e)) throw createError({ statusCode: 400, statusMessage: CAPTCHA_FAILED_MESSAGE, data: { code: 'captcha_failed' } })
    if (e.status === 429 || e.code === 'over_request_rate_limit') throw createError({ statusCode: 429, statusMessage: 'Too many attempts. Try again in a few minutes.' })
    if (e.code === 'invalid_credentials' || e.status === 400) throw createError({ statusCode: 400, statusMessage: 'The password is wrong.', data: { code: 'wrong_password' } })
    throw createError({ statusCode: 502, statusMessage: 'Could not check the password. Try again in a moment.' })
  }

  const admin = serviceClient()
  try {
    await removeUserFiles(admin.storage.from(ASSET_BUCKET), user.id)
  } catch (e) {
    console.error('[account delete] storage cleanup failed:', (e as Error).message)
    throw createError({ statusCode: 502, statusMessage: 'Could not remove your stored files. Nothing was deleted; try again in a moment.' })
  }
  const { error } = await admin.auth.admin.deleteUser(user.id)
  if (error) {
    console.error('[account delete] deleteUser failed:', error.message)
    throw createError({ statusCode: 502, statusMessage: 'Your files were removed but the account could not be deleted. Try again; if it keeps failing, contact the operator.' })
  }
  forgetAccount(user.id)
  for (const name of Object.keys(parseCookies(event))) if (name.startsWith('sb-')) deleteCookie(event, name, { path: '/' })
  return { deleted: true }
})
