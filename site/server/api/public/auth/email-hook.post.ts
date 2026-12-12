import { buildAuthMails, mailConfig, sendWithResend, verifyHookSignature, type HookPayload } from '../../../utils/mailer'

// Supabase Auth "Send Email" hook: Supabase posts every auth e-mail here instead of sending it, and this route sends
// it through Resend. Public by necessity (Supabase has no session); the signature over the raw body is the
// authentication, so nothing is read from the body before it verifies. Setup: site/README.md, "E-mail with Resend".
// Errors use the shape Supabase expects from a hook: { error: { http_code, message } }.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const fail = (status: number, message: string) => {
    setResponseStatus(event, status)
    return { error: { http_code: status, message } }
  }
  const { config, missing } = mailConfig()
  if (missing.length) {
    console.error('[mail] hook called but not configured, missing:', missing.join(', '))
    return fail(503, 'E-mail is not configured on the site.')
  }
  const raw = (await readRawBody(event, 'utf8')) ?? ''
  if (raw.length > 100_000) return fail(413, 'Payload too large.')
  const id = getHeader(event, 'webhook-id')
  const check = verifyHookSignature(config.hookSecret, { id, timestamp: getHeader(event, 'webhook-timestamp'), signature: getHeader(event, 'webhook-signature') }, raw)
  if (!check.ok) {
    console.error('[mail] hook signature rejected:', check.reason)
    return fail(401, 'Invalid signature.')
  }
  let payload: HookPayload
  try {
    payload = JSON.parse(raw) as HookPayload
  } catch {
    return fail(400, 'Invalid payload.')
  }
  const type = payload.email_data?.email_action_type ?? ''
  // Links must point at this site. EDO_SITE_URL wins; otherwise the address Supabase called (the hook URL is this site).
  const siteUrl = config.siteUrl || getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin
  const mails = buildAuthMails(payload, siteUrl)
  if (!mails.length) {
    console.error('[mail] no message for action:', String(type).slice(0, 40))
    return fail(422, 'Unsupported e-mail action.')
  }
  try {
    // The webhook id makes a retry by Supabase idempotent at Resend (no second copy of the same mail).
    for (const [i, mail] of mails.entries()) await sendWithResend(config, mail, `${id}-${i}`)
  } catch (e) {
    console.error('[mail] send failed:', type, (e as Error).message)
    return fail(502, 'The e-mail could not be sent.')
  }
  return {}
})
