import { clientIp } from '../../utils/authpublic'
import { serverSupabaseClient } from '#supabase/server'
import type { EmailOtpType } from '@supabase/supabase-js'

// Target of the links in the account e-mails, "token hash" flow for SSR. The e-mails are built in
// server/utils/mailer.ts (Resend); with Supabase's own sender the templates must be edited to the same shape:
//   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email      (confirm signup)
//   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery   (reset password)
// The token is verified here, on the server; the module's server client writes the session cookies on success. The
// destination is fixed by the token type, never taken from the URL (no open redirect).
const perIp = createRateLimiter(30, 10 * 60_000)
const TYPES = new Set<string>(['signup', 'email', 'recovery', 'invite', 'email_change'])

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
  const q = getQuery(event)
  const hash = typeof q.token_hash === 'string' ? q.token_hash : ''
  const type = typeof q.type === 'string' ? q.type : ''
  // An invited account has no password yet: it lands on the same "choose a password" page as a recovery.
  const kind = type === 'recovery' || type === 'invite' ? 'recovery' : 'email'
  if (!perIp(clientIp(event)).ok) return sendRedirect(event, `/auth/error?type=${kind}&reason=rate`, 302)
  if (!hash || hash.length > 200 || !TYPES.has(type)) return sendRedirect(event, `/auth/error?type=${kind}&reason=invalid`, 302)

  const client = await serverSupabaseClient(event)
  const { error } = await client.auth.verifyOtp({ type: type as EmailOtpType, token_hash: hash })
  if (error) {
    console.error('[auth] link verification failed:', (error as { code?: string }).code ?? '')
    return sendRedirect(event, `/auth/error?type=${kind}&reason=expired`, 302)
  }
  return sendRedirect(event, kind === 'recovery' ? '/reset' : '/', 302)
})
