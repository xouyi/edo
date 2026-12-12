import { describe, expect, test } from 'bun:test'
import { buildAuthMails, mailConfig, sendWithResend, signHookBody, verifyHookSignature } from '../server/utils/mailer.ts'

const SECRET = `v1,whsec_${Buffer.from('0123456789abcdef0123456789abcdef').toString('base64')}`
const NOW = 1_800_000_000_000
const ts = String(NOW / 1000)
const body = JSON.stringify({ user: { email: 'a@example.com' }, email_data: { token_hash: 'h1', email_action_type: 'signup' } })
const signed = (b = body, id = 'msg_1', t = ts) => ({ id, timestamp: t, signature: `v1,${signHookBody(SECRET, id, t, b)}` })

describe('hook signature', () => {
  test('accepts a correct signature, also among several and without the v1, prefix on the secret', () => {
    expect(verifyHookSignature(SECRET, signed(), body, NOW)).toEqual({ ok: true })
    const h = signed()
    expect(verifyHookSignature(SECRET, { ...h, signature: `v1,AAAA ${h.signature}` }, body, NOW).ok).toBe(true)
    expect(verifyHookSignature(SECRET.replace('v1,', ''), h, body, NOW).ok).toBe(true)
  })
  test('rejects a changed body, id, timestamp, another secret, and missing headers', () => {
    const h = signed()
    expect(verifyHookSignature(SECRET, h, body + ' ', NOW).ok).toBe(false)
    expect(verifyHookSignature(SECRET, { ...h, id: 'msg_2' }, body, NOW).ok).toBe(false)
    expect(verifyHookSignature(SECRET, { ...h, timestamp: String(NOW / 1000 + 1) }, body, NOW).ok).toBe(false)
    expect(verifyHookSignature(`v1,whsec_${Buffer.from('another-secret-another-secret!!').toString('base64')}`, h, body, NOW).ok).toBe(false)
    expect(verifyHookSignature(SECRET, { id: 'msg_1', timestamp: ts }, body, NOW).ok).toBe(false)
    expect(verifyHookSignature(SECRET, { ...h, signature: h.signature.replace('v1,', 'v2,') }, body, NOW).ok).toBe(false)
  })
  test('rejects an old or future timestamp even when correctly signed (replay)', () => {
    for (const offset of [-301, 301]) {
      const t = String(NOW / 1000 + offset)
      expect(verifyHookSignature(SECRET, signed(body, 'msg_1', t), body, NOW)).toEqual({ ok: false, reason: 'timestamp outside tolerance' })
    }
    expect(verifyHookSignature(SECRET, signed(body, 'msg_1', String(NOW / 1000 - 299)), body, NOW).ok).toBe(true)
  })
  test('an empty or malformed secret never verifies', () => {
    for (const s of ['', 'v1,whsec_', 'short', 'not base64 !!']) expect(verifyHookSignature(s, signed(), body, NOW).ok).toBe(false)
  })
})

describe('messages', () => {
  const site = 'https://edo.example.com'
  test('sign-up and recovery link to /auth/confirm with the type the route expects', () => {
    const [signup] = buildAuthMails({ user: { email: 'a@example.com' }, email_data: { token_hash: 'abc+/=', email_action_type: 'signup' } }, site)
    expect(signup!.to).toBe('a@example.com')
    expect(signup!.text).toContain('https://edo.example.com/auth/confirm?token_hash=abc%2B%2F%3D&type=email')
    expect(signup!.html).toContain('token_hash=abc%2B%2F%3D&amp;type=email')
    const [rec] = buildAuthMails({ user: { email: 'a@example.com' }, email_data: { token_hash: 'r1', email_action_type: 'recovery' } }, site)
    expect(rec!.text).toContain('/auth/confirm?token_hash=r1&type=recovery')
    expect(rec!.subject).toContain('Reset')
  })
  test('invite, magic link and reauthentication', () => {
    expect(buildAuthMails({ user: { email: 'a@example.com' }, email_data: { token_hash: 'i', email_action_type: 'invite' } }, site)[0]!.text).toContain('type=invite')
    expect(buildAuthMails({ user: { email: 'a@example.com' }, email_data: { token_hash: 'm', email_action_type: 'magiclink' } }, site)[0]!.text).toContain('type=email')
    const [code] = buildAuthMails({ user: { email: 'a@example.com' }, email_data: { token: '123456', email_action_type: 'reauthentication' } }, site)
    expect(code!.text).toContain('123456')
    expect(code!.text).not.toContain('/auth/confirm')
  })
  test('e-mail change: one message per address that has to confirm', () => {
    const both = buildAuthMails({ user: { email: 'old@example.com', new_email: 'new@example.com' }, email_data: { token_hash: 'forNew', token_hash_new: 'forOld', email_action_type: 'email_change' } }, site)
    expect(both.map((m) => m.to)).toEqual(['old@example.com', 'new@example.com'])
    expect(both[0]!.text).toContain('token_hash=forOld&type=email_change')
    expect(both[1]!.text).toContain('token_hash=forNew&type=email_change')
    expect(buildAuthMails({ user: { email: 'old@example.com', new_email: 'new@example.com' }, email_data: { token_hash: 'h', email_action_type: 'email_change' } }, site).map((m) => m.to)).toEqual(['new@example.com'])
  })
  test('notifications carry no link or code', () => {
    const [n] = buildAuthMails({ user: { email: 'a@example.com' }, email_data: { token: '123456', token_hash: 'h', email_action_type: 'password_changed_notification' } }, site)
    expect(n!.text).toContain('password of your edo account was changed')
    expect(n!.text).not.toMatch(/auth\/confirm|123456/)
    expect(n!.html).not.toMatch(/auth\/confirm|123456|<a /)
    expect(buildAuthMails({ user: { email: 'a@example.com' }, email_data: { email_action_type: 'mfa_factor_enrolled_notification' } }, site)).toHaveLength(1)
  })
  test('unknown action, missing address or missing token give no message', () => {
    expect(buildAuthMails({ user: { email: 'a@example.com' }, email_data: { token_hash: 'x', email_action_type: 'something_new' } }, site)).toEqual([])
    expect(buildAuthMails({ user: {}, email_data: { token_hash: 'x', email_action_type: 'signup' } }, site)).toEqual([])
    expect(buildAuthMails({ user: { email: 'a@example.com' }, email_data: { email_action_type: 'signup' } }, site)).toEqual([])
    expect(buildAuthMails({}, site)).toEqual([])
  })
})

describe('resend', () => {
  const mail = { to: 'a@example.com', subject: 's', html: '<p>h</p>', text: 't' }
  test('posts the message with the key, the sender and the idempotency key', async () => {
    let seen: { url: string; init: RequestInit } | undefined
    const f = (async (url: string, init: RequestInit) => { seen = { url, init }; return Response.json({ id: 'x' }) }) as unknown as typeof fetch
    await sendWithResend({ apiKey: 're_test', from: 'edo <no-reply@example.com>' }, mail, 'msg_1-0', f)
    expect(seen!.url).toBe('https://api.resend.com/emails')
    const h = seen!.init.headers as Record<string, string>
    expect(h.Authorization).toBe('Bearer re_test')
    expect(h['Idempotency-Key']).toBe('msg_1-0')
    expect(JSON.parse(seen!.init.body as string)).toEqual({ from: 'edo <no-reply@example.com>', to: ['a@example.com'], subject: 's', html: '<p>h</p>', text: 't' })
  })
  test('an error answer or a network failure throws without the key or the address', async () => {
    const denied = (async () => Response.json({ name: 'validation_error', message: 'The example.com domain is not verified.' }, { status: 403 })) as unknown as typeof fetch
    const e1 = await sendWithResend({ apiKey: 're_secret', from: 'f@example.com' }, mail, 'k', denied).catch((e) => e as Error)
    expect((e1 as Error).message).toBe('Resend answered 403 validation_error: The example.com domain is not verified.')
    const down = (async () => { throw new TypeError('fetch failed') }) as unknown as typeof fetch
    const e2 = await sendWithResend({ apiKey: 're_secret', from: 'f@example.com' }, mail, 'k', down).catch((e) => e as Error)
    expect((e2 as Error).message).toBe('Resend could not be reached (TypeError)')
    for (const e of [e1, e2]) expect((e as Error).message).not.toMatch(/re_secret|a@example\.com/)
  })
})

test('mailConfig lists what is missing and trims the site URL', () => {
  expect(mailConfig({}).missing).toEqual(['RESEND_API_KEY', 'EDO_MAIL_FROM', 'EDO_MAIL_HOOK_SECRET'])
  const { config, missing } = mailConfig({ RESEND_API_KEY: ' re_x ', EDO_MAIL_FROM: 'a@b.c', EDO_MAIL_HOOK_SECRET: 's', EDO_SITE_URL: 'https://edo.example.com/' })
  expect(missing).toEqual([])
  expect(config).toEqual({ apiKey: 're_x', from: 'a@b.c', hookSecret: 's', siteUrl: 'https://edo.example.com' })
})
