import { describe, expect, mock, test } from 'bun:test'
import {
  ANTHROPIC_KEY_RE, clientCacheSize, clientForKey, KeyError, pickClaudeKey, saveKey, testStoredKey, verifyAnthropicKey,
  type KeyStore, type StoredKey,
} from '../server/utils/aikey'
import { decryptForUser, encryptForUser } from '../server/utils/sealed'

const SECRET = 's'.repeat(40)
const KEY = 'sk-ant-api03-' + 'a'.repeat(40) + 'abcd'
const OWN = 'sk-ant-own'
const SERVER = 'sk-ant-server'

describe('key selection', () => {
  const rows: { own: string | null; server: string | null; owner: boolean; expect: string }[] = [
    { own: OWN, server: SERVER, owner: true, expect: 'own' },
    { own: OWN, server: SERVER, owner: false, expect: 'own' },
    { own: OWN, server: null, owner: true, expect: 'own' },
    { own: OWN, server: null, owner: false, expect: 'own' },
    { own: null, server: SERVER, owner: true, expect: 'server' },
    { own: null, server: SERVER, owner: false, expect: 'none' },
    { own: null, server: null, owner: true, expect: 'none' },
    { own: null, server: null, owner: false, expect: 'none' },
  ]
  for (const r of rows) {
    test(`own ${r.own ? 'yes' : 'no'}, server ${r.server ? 'yes' : 'no'}, owner ${r.owner} -> ${r.expect}`, () => {
      const p = pickClaudeKey({ ownKey: r.own, serverKey: r.server, owner: r.owner })
      expect(p ? p.source : 'none').toBe(r.expect)
      if (p) expect(p.key).toBe(r.expect === 'own' ? OWN : SERVER)
    })
  }
  test('a non-owner never gets the server key, even with an empty own key', () => {
    expect(pickClaudeKey({ ownKey: '', serverKey: SERVER, owner: false })).toBeNull()
  })
})

describe('encryption', () => {
  test('round trip; the key is not in the ciphertext', () => {
    const c = encryptForUser(SECRET, 'claude-key', 'U1', KEY)
    expect(decryptForUser(SECRET, 'claude-key', 'U1', c)).toBe(KEY)
    expect(c).not.toContain(KEY.slice(0, 20))
    expect(Buffer.from(c, 'base64url').toString('latin1')).not.toContain('sk-ant')
  })
  test('randomised', () => {
    expect(encryptForUser(SECRET, 'claude-key', 'U1', KEY)).not.toBe(encryptForUser(SECRET, 'claude-key', 'U1', KEY))
  })
  test('a row copied to another user cannot be decrypted', () => {
    const c = encryptForUser(SECRET, 'claude-key', 'U1', KEY)
    expect(decryptForUser(SECRET, 'claude-key', 'U2', c)).toBeNull()
  })
  test('wrong secret, wrong purpose and tampering fail', () => {
    const c = encryptForUser(SECRET, 'claude-key', 'U1', KEY)
    expect(decryptForUser('t'.repeat(40), 'claude-key', 'U1', c)).toBeNull()
    expect(decryptForUser(SECRET, 'practice', 'U1', c)).toBeNull()
    const raw = Buffer.from(c, 'base64url')
    for (const i of [0, 13, raw.length - 1]) {
      const bad = Buffer.from(raw)
      bad[i] = bad[i]! ^ 1
      expect(decryptForUser(SECRET, 'claude-key', 'U1', bad.toString('base64url'))).toBeNull()
    }
    expect(decryptForUser(SECRET, 'claude-key', 'U1', 'x')).toBeNull()
  })
})

function memStore(): KeyStore & { rows: Map<string, StoredKey> } {
  const rows = new Map<string, StoredKey>()
  return { rows, get: async (u) => rows.get(u) ?? null, put: async (u, r) => void rows.set(u, r), remove: async (u) => void rows.delete(u) }
}
const ok = async () => ({ ok: true as const })

describe('saving a key (Anthropic mocked)', () => {
  test('format is checked before anything is called', async () => {
    const verify = mock(ok)
    for (const bad of ['', 'sk-ant-', 'sk-ant- x', 'sk-xxx-' + 'a'.repeat(40), 'sk-ant-' + 'a'.repeat(10), KEY + ' ', 'sk-ant-' + 'é'.repeat(30)]) {
      await expect(saveKey({ userId: 'U1', key: bad, secret: SECRET, store: memStore(), verify })).rejects.toMatchObject({ status: 400, code: 'invalid_key_format' })
    }
    expect(verify).not.toHaveBeenCalled()
    expect(ANTHROPIC_KEY_RE.test(KEY)).toBe(true)
  })
  test('stores it encrypted with the last four characters, and never returns it', async () => {
    const store = memStore()
    const r = await saveKey({ userId: 'U1', key: KEY, secret: SECRET, store, verify: ok, now: () => new Date('2026-12-13T10:00:00Z') })
    expect(r).toEqual({ last4: 'abcd', addedAt: '2026-12-13T10:00:00.000Z' })
    expect(JSON.stringify(r)).not.toContain('sk-ant')
    const row = store.rows.get('U1')!
    expect(row.last4).toBe('abcd')
    expect(row.ciphertext).not.toContain('sk-ant')
    expect(decryptForUser(SECRET, 'claude-key', 'U1', row.ciphertext)).toBe(KEY)
  })
  test('replacing overwrites the single row', async () => {
    const store = memStore()
    await saveKey({ userId: 'U1', key: KEY, secret: SECRET, store, verify: ok })
    await saveKey({ userId: 'U1', key: KEY.slice(0, -4) + 'wxyz', secret: SECRET, store, verify: ok })
    expect(store.rows.size).toBe(1)
    expect(store.rows.get('U1')!.last4).toBe('wxyz')
  })
  test('without EDO_SECRET saving is refused with a clear message and nothing is verified or stored', async () => {
    const store = memStore()
    const verify = mock(ok)
    const e = await saveKey({ userId: 'U1', key: KEY, secret: null, store, verify }).catch((x) => x)
    expect(e).toBeInstanceOf(KeyError)
    expect(e).toMatchObject({ status: 503, code: 'secret_not_configured' })
    expect(e.message).toContain('EDO_SECRET')
    expect(verify).not.toHaveBeenCalled()
    expect(store.rows.size).toBe(0)
  })
  test('a key Anthropic rejects is not stored', async () => {
    const store = memStore()
    const e = await saveKey({ userId: 'U1', key: KEY, secret: SECRET, store, verify: async () => ({ ok: false, reason: 'invalid' }) }).catch((x) => x)
    expect(e).toMatchObject({ status: 400, code: 'key_invalid' })
    expect(store.rows.size).toBe(0)
    expect((await saveKey({ userId: 'U1', key: KEY, secret: SECRET, store, verify: async () => ({ ok: false, reason: 'unreachable' }) }).catch((x) => x)).status).toBe(502)
    expect((await saveKey({ userId: 'U1', key: KEY, secret: SECRET, store, verify: async () => ({ ok: false, reason: 'rate_limited' }) }).catch((x) => x)).status).toBe(429)
  })
  test('test key: works, fails, nothing stored, wrong user', async () => {
    const store = memStore()
    expect(await testStoredKey({ userId: 'U1', secret: SECRET, store, verify: ok })).toEqual({ ok: false, message: 'No readable key is stored. Add it again.' })
    await saveKey({ userId: 'U1', key: KEY, secret: SECRET, store, verify: ok })
    const seen: string[] = []
    expect(await testStoredKey({ userId: 'U1', secret: SECRET, store, verify: async (k) => (seen.push(k), { ok: true }) })).toEqual({ ok: true, message: 'The key works.' })
    expect(seen).toEqual([KEY])
    expect((await testStoredKey({ userId: 'U1', secret: SECRET, store, verify: async () => ({ ok: false, reason: 'invalid' }) })).ok).toBe(false)
    // the row copied under another user id does not decrypt
    store.rows.set('U2', store.rows.get('U1')!)
    expect((await testStoredKey({ userId: 'U2', secret: SECRET, store, verify: ok })).ok).toBe(false)
  })
})

describe('verifyAnthropicKey', () => {
  const fail = (status: number) => async () => { throw Object.assign(new Error('x'), { status }) }
  test('maps Anthropic answers', async () => {
    expect(await verifyAnthropicKey(KEY, async () => {})).toEqual({ ok: true })
    expect(await verifyAnthropicKey(KEY, fail(401))).toEqual({ ok: false, reason: 'invalid' })
    expect(await verifyAnthropicKey(KEY, fail(403))).toEqual({ ok: false, reason: 'forbidden' })
    expect(await verifyAnthropicKey(KEY, fail(429))).toEqual({ ok: false, reason: 'rate_limited' })
    expect(await verifyAnthropicKey(KEY, fail(500))).toEqual({ ok: false, reason: 'unreachable' })
    expect(await verifyAnthropicKey(KEY, async () => { throw new Error('ECONNRESET') })).toEqual({ ok: false, reason: 'unreachable' })
  })
})

describe('client cache', () => {
  test('one client per key, a different key never gets another account\'s client, and the cache is bounded', () => {
    const a = clientForKey('sk-ant-' + 'a'.repeat(30))
    expect(clientForKey('sk-ant-' + 'a'.repeat(30))).toBe(a)
    expect(clientForKey('sk-ant-' + 'b'.repeat(30))).not.toBe(a)
    for (let i = 0; i < 200; i++) clientForKey('sk-ant-' + String(i).padStart(30, 'x'))
    expect(clientCacheSize()).toBeLessThanOrEqual(64)
  })
})
