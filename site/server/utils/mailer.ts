import { createHmac, timingSafeEqual } from 'node:crypto'

// Account e-mails through Resend. Supabase Auth does not send the mail itself: its "Send Email" hook posts every
// auth e-mail (confirmation, recovery, ...) to /api/public/auth/email-hook, signed with a shared secret
// (Standard Webhooks). This file is the pure part: verify the signature, build the messages, call Resend.
// No Nitro imports here, so the tests can load it directly.

export type MailConfig = { apiKey: string; from: string; hookSecret: string; siteUrl: string }

/** Reads the mail settings from the environment. `missing` lists what is not set (empty = ready). */
export function mailConfig(env: Record<string, string | undefined> = process.env): { config: MailConfig; missing: string[] } {
  const config = {
    apiKey: (env.RESEND_API_KEY ?? '').trim(),
    from: (env.EDO_MAIL_FROM ?? '').trim(),
    hookSecret: (env.EDO_MAIL_HOOK_SECRET ?? '').trim(),
    siteUrl: (env.EDO_SITE_URL ?? '').trim().replace(/\/+$/, ''),
  }
  const missing: string[] = []
  if (!config.apiKey) missing.push('RESEND_API_KEY')
  if (!config.from) missing.push('EDO_MAIL_FROM')
  if (!config.hookSecret) missing.push('EDO_MAIL_HOOK_SECRET')
  return { config, missing }
}

const TOLERANCE_SEC = 5 * 60

/** The raw key bytes of a Supabase hook secret (`v1,whsec_<base64>`; the prefixes are optional). Null when unusable. */
function secretBytes(secret: string): Buffer | null {
  const b64 = secret.trim().replace(/^v1,/, '').replace(/^whsec_/, '')
  if (!b64 || !/^[A-Za-z0-9+/_-]+=*$/.test(b64)) return null
  const key = Buffer.from(b64, 'base64')
  return key.length >= 16 ? key : null
}

export function signHookBody(secret: string, id: string, timestamp: string, body: string): string {
  const key = secretBytes(secret)
  if (!key) throw new Error('unusable hook secret')
  return createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64')
}

/**
 * Standard Webhooks check: `webhook-signature` holds one or more `v1,<base64 hmac>` entries over `id.timestamp.body`;
 * the timestamp must be within five minutes. Returns a reason on failure (for the log, never sent to the caller).
 */
export function verifyHookSignature(
  secret: string,
  headers: { id?: string; timestamp?: string; signature?: string },
  body: string,
  nowMs: number = Date.now(),
): { ok: true } | { ok: false; reason: string } {
  const { id, timestamp, signature } = headers
  if (!id || !timestamp || !signature) return { ok: false, reason: 'missing headers' }
  if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: 'bad timestamp' }
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > TOLERANCE_SEC) return { ok: false, reason: 'timestamp outside tolerance' }
  let expected: Buffer
  try {
    expected = Buffer.from(signHookBody(secret, id, timestamp, body), 'base64')
  } catch {
    return { ok: false, reason: 'unusable secret' }
  }
  for (const entry of signature.split(' ')) {
    const [version, sig] = entry.split(',')
    if (version !== 'v1' || !sig) continue
    const given = Buffer.from(sig, 'base64')
    if (given.length === expected.length && timingSafeEqual(given, expected)) return { ok: true }
  }
  return { ok: false, reason: 'signature mismatch' }
}

export type HookPayload = {
  user?: { email?: string; new_email?: string }
  email_data?: { token?: string; token_hash?: string; token_new?: string; token_hash_new?: string; email_action_type?: string }
}

export type Mail = { to: string; subject: string; html: string; text: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

type Copy = { subject: string; heading: string; body: string; button: string }
const COPY: Record<string, Copy> = {
  signup: { subject: 'Confirm your e-mail for edo', heading: 'Confirm your e-mail', body: 'Confirm this address to finish creating your edo account.', button: 'Confirm e-mail address' },
  recovery: { subject: 'Reset your edo password', heading: 'Reset your password', body: 'Someone asked to reset the password of the edo account with this address. If that was you, choose a new password.', button: 'Choose a new password' },
  invite: { subject: 'You are invited to edo', heading: 'You are invited', body: 'An account was created for you on edo. Accept the invitation and choose a password.', button: 'Accept and choose a password' },
  magiclink: { subject: 'Your edo sign-in link', heading: 'Sign in to edo', body: 'Use this link to sign in. It works once.', button: 'Sign in' },
  email_change: { subject: 'Confirm the new e-mail for edo', heading: 'Confirm the e-mail change', body: 'Confirm that the e-mail address of your edo account should change.', button: 'Confirm the change' },
}

// `type` values understood by /auth/confirm (Supabase verifyOtp types).
const LINK_TYPE: Record<string, string> = { signup: 'email', recovery: 'recovery', invite: 'invite', magiclink: 'email', email: 'email', email_change: 'email_change' }
COPY.email = COPY.magiclink!

// Security notices (sent only when switched on in Supabase): no link, nothing to click.
const NOTICE: Record<string, string> = {
  password_changed_notification: 'The password of your edo account was changed.',
  email_changed_notification: 'The e-mail address of your edo account was changed.',
}

type Action = { url: string } | { code: string } | { notice: true }

function layout(c: Copy, action: Action): { html: string; text: string } {
  const footer = 'notice' in action ? 'If this was not you, reset your password now and check who has access to your e-mail.' : 'If you did not ask for this, you can ignore this e-mail. The link expires and works once.'
  const main = 'url' in action
    ? `<p style="margin:28px 0"><a href="${esc(action.url)}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">${esc(c.button)}</a></p>
<p style="margin:0 0 8px;color:#666666;font-size:13px">Or copy this address into your browser:</p>
<p style="margin:0;word-break:break-all;font-size:13px"><a href="${esc(action.url)}" style="color:#444444">${esc(action.url)}</a></p>`
    : 'notice' in action ? '' : `<p style="margin:28px 0;font-size:28px;font-weight:700;letter-spacing:6px;font-family:ui-monospace,Menlo,Consolas,monospace">${esc(action.code)}</p>`
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f2"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font-size:18px;font-weight:700;letter-spacing:-0.02em">edo</p>
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">${esc(c.heading)}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#333333">${esc(c.body)}</p>
${main}
<p style="margin:28px 0 0;padding-top:20px;border-top:1px solid #eeeeee;color:#888888;font-size:12px;line-height:1.5">${esc(footer)}</p>
</td></tr></table>
</td></tr></table>
</body></html>`
  const text = `${c.heading}\n\n${c.body}\n\n${'url' in action ? `${action.url}\n\n` : 'code' in action ? `${action.code}\n\n` : ''}${footer}\n`
  return { html, text }
}

/**
 * The messages for one hook call. Links point at this site's /auth/confirm with the token hash, so the session is
 * created on the server. Returns [] for an action this site does not know (the caller reports that as an error).
 */
export function buildAuthMails(payload: HookPayload, siteUrl: string): Mail[] {
  const type = payload.email_data?.email_action_type ?? ''
  const d = payload.email_data ?? {}
  const email = payload.user?.email ?? ''
  const link = (hash: string) => `${siteUrl}/auth/confirm?token_hash=${encodeURIComponent(hash)}&type=${LINK_TYPE[type]}`
  const mail = (to: string, c: Copy, action: Action): Mail => ({ to, subject: c.subject, ...layout(c, action) })

  if (type === 'reauthentication') {
    if (!email || !d.token) return []
    return [mail(email, { subject: 'Your edo confirmation code', heading: 'Confirmation code', body: 'Enter this code to confirm the change to your edo account.', button: '' }, { code: d.token })]
  }
  if (type.endsWith('_notification')) {
    if (!email) return []
    return [mail(email, { subject: 'Your edo account was changed', heading: 'Account change', body: NOTICE[type] ?? 'A security setting of your edo account was changed.', button: '' }, { notice: true })]
  }
  const copy = COPY[type]
  if (!copy) return []
  if (type === 'email_change') {
    // Supabase's naming: with "secure e-mail change" on, both addresses must confirm; the current address gets
    // token_hash_new and the new address gets token_hash. With one hash only, the new address confirms.
    const newEmail = payload.user?.new_email ?? ''
    const out: Mail[] = []
    if (d.token_hash_new && email) out.push(mail(email, copy, { url: link(d.token_hash_new) }))
    if (d.token_hash && newEmail) out.push(mail(newEmail, copy, { url: link(d.token_hash) }))
    return out
  }
  if (!email || !d.token_hash) return []
  return [mail(email, copy, { url: link(d.token_hash) })]
}

/** Sends one message through Resend's HTTP API. Throws an Error whose message is safe to log (no address, no key). */
export async function sendWithResend(
  config: Pick<MailConfig, 'apiKey' | 'from'>,
  mail: Mail,
  idempotencyKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  let res: Response
  try {
    res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ from: config.from, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
      signal: AbortSignal.timeout(4000), // Supabase gives a hook five seconds
    })
  } catch (e) {
    throw new Error(`Resend could not be reached (${(e as Error).name})`)
  }
  if (res.ok) return
  const info = (await res.json().catch(() => null)) as { name?: string; message?: string } | null
  // Resend's own message names the cause (unverified domain, invalid key, test-mode recipient); it holds no secret.
  throw new Error(`Resend answered ${res.status}${info?.name ? ` ${info.name}` : ''}${info?.message ? `: ${info.message.slice(0, 200)}` : ''}`)
}
