import Anthropic from '@anthropic-ai/sdk'
import { createHash } from 'node:crypto'
import { decryptForUser, encryptForUser } from './sealed'

// Every account brings its own Claude API key. The server's ANTHROPIC_API_KEY is used for owner accounts only (the e-mails
// in EDO_ALLOWED_EMAILS). The key is stored encrypted (AES-256-GCM, user id bound), readable only by this server with the
// service role, and never returned, logged or sent to the browser.

export const AI_KEY_PURPOSE = 'claude-key'
export const ANTHROPIC_KEY_RE = /^sk-ant-[A-Za-z0-9_-]{20,300}$/

export type KeySource = 'own' | 'server'

/** Which key an account uses: its own; else the server's, for owner accounts only; else none. */
export function pickClaudeKey(i: { ownKey: string | null; serverKey: string | null; owner: boolean }): { key: string; source: KeySource } | null {
  if (i.ownKey) return { key: i.ownKey, source: 'own' }
  if (i.owner && i.serverKey) return { key: i.serverKey, source: 'server' }
  return null
}

export function last4(key: string): string {
  return key.slice(-4)
}

export interface StoredKey { ciphertext: string; last4: string; added_at: string }
export interface KeyStore {
  get(userId: string): Promise<StoredKey | null>
  put(userId: string, row: StoredKey): Promise<void>
  remove(userId: string): Promise<void>
}

/** The table `edo.user_ai_keys`, through the service role (no browser role can read the ciphertext). Every call is scoped by user id. */
function dbStore(): KeyStore {
  const t = () => serviceClient().from('user_ai_keys')
  return {
    async get(userId) {
      const { data, error } = await t().select('ciphertext, last4, added_at').eq('user_id', userId).maybeSingle()
      if (error) throw error
      return (data as StoredKey | null) ?? null
    },
    async put(userId, row) {
      const { error } = await t().upsert({ user_id: userId, ...row }, { onConflict: 'user_id' })
      if (error) throw error
    },
    async remove(userId) {
      const { error } = await t().delete().eq('user_id', userId)
      if (error) throw error
    },
  }
}

export function keyStore(): KeyStore {
  // Dev only (removed from production builds): an in-memory store for fixture mode.
  if (import.meta.dev && process.env.EDO_FIXTURE === '1') return (globalThis as unknown as { __edoFixtureApi: { keyStore: KeyStore } }).__edoFixtureApi.keyStore
  return dbStore()
}

/** `EDO_SECRET` when it is long enough to derive a key from, else null. */
export function storageSecret(): string | null {
  if (import.meta.dev && process.env.EDO_FIXTURE === '1') return (globalThis as unknown as { __edoFixtureApi: { secret: string } }).__edoFixtureApi.secret
  const s = (process.env.EDO_SECRET || useRuntimeConfig().edoSecret || '').trim()
  return s.length >= 32 ? s : null
}

/** The user's own key, decrypted, or null (none stored, EDO_SECRET missing or changed). Scoped by user id. */
export async function loadOwnKey(userId: string): Promise<string | null> {
  let row: StoredKey | null
  try {
    row = await keyStore().get(userId)
  } catch (e) {
    console.error('[ai] could not read the stored key:', (e as { code?: string }).code ?? '')
    return null
  }
  if (!row?.ciphertext) return null
  const secret = storageSecret()
  if (!secret) return null
  const key = decryptForUser(secret, AI_KEY_PURPOSE, userId, row.ciphertext)
  if (!key) console.error('[ai] a stored key could not be decrypted (EDO_SECRET changed?)')
  return key
}

// One client per distinct key, never shared by accident: the map is keyed by a hash of the key. Bounded, least recently used out.
const MAX_CLIENTS = 64
const clients = new Map<string, Anthropic>()

export function clientForKey(key: string): Anthropic {
  const id = createHash('sha256').update(key).digest('hex')
  let c = clients.get(id)
  if (c) clients.delete(id)
  else c = new Anthropic({ apiKey: key, maxRetries: 1, timeout: 60_000 })
  clients.set(id, c)
  if (clients.size > MAX_CLIENTS) clients.delete(clients.keys().next().value as string)
  return c
}

export function clientCacheSize(): number {
  return clients.size
}

export type KeyCheck = { ok: true } | { ok: false; reason: 'invalid' | 'forbidden' | 'rate_limited' | 'unreachable' }

/** Checks a key with a call that costs nothing: listing models (no tokens are generated). */
export async function verifyAnthropicKey(key: string, probe?: (key: string) => Promise<void>): Promise<KeyCheck> {
  try {
    if (probe) await probe(key)
    else await new Anthropic({ apiKey: key, maxRetries: 0, timeout: 15_000 }).models.list({ limit: 1 })
    return { ok: true }
  } catch (e) {
    const status = (e as { status?: number }).status
    if (status === 401) return { ok: false, reason: 'invalid' }
    if (status === 403) return { ok: false, reason: 'forbidden' }
    if (status === 429) return { ok: false, reason: 'rate_limited' }
    return { ok: false, reason: 'unreachable' }
  }
}

export const KEY_CHECK_MESSAGES: Record<Exclude<KeyCheck, { ok: true }>['reason'], string> = {
  invalid: 'Anthropic rejected this key. Check that you copied all of it.',
  forbidden: 'This key is not allowed to list models. Create a key with default permissions.',
  rate_limited: 'Anthropic is rate limiting this key. Try again in a minute.',
  unreachable: 'Could not reach Anthropic to check the key. Try again in a moment.',
}

/** `verifyAnthropicKey`, except in fixture mode (dev only), where no network is used: a key ending in `bad0` fails. */
export async function verifyKey(key: string): Promise<KeyCheck> {
  if (import.meta.dev && process.env.EDO_FIXTURE === '1') return key.endsWith('bad0') ? { ok: false, reason: 'invalid' } : { ok: true }
  return verifyAnthropicKey(key)
}

/** A problem the key routes report to the user: plain sentence, HTTP status, short machine code. */
export class KeyError extends Error {
  constructor(public status: number, message: string, public code: string) {
    super(message)
  }
}

/** Validates, verifies (free call), encrypts and stores the key. Everything injectable so it runs in tests without Nuxt or the network. */
export async function saveKey(i: {
  userId: string
  key: string
  secret: string | null
  store: KeyStore
  verify: (key: string) => Promise<KeyCheck>
  now?: () => Date
}): Promise<{ last4: string; addedAt: string }> {
  if (!i.secret) throw new KeyError(503, 'Saving a key needs EDO_SECRET on the server (at least 32 characters). Ask the site operator to set it.', 'secret_not_configured')
  if (!ANTHROPIC_KEY_RE.test(i.key)) throw new KeyError(400, 'That does not look like a Claude API key. It starts with sk-ant- and has no spaces.', 'invalid_key_format')
  const check = await i.verify(i.key)
  if (!check.ok) throw new KeyError(check.reason === 'unreachable' ? 502 : check.reason === 'rate_limited' ? 429 : 400, KEY_CHECK_MESSAGES[check.reason], `key_${check.reason}`)
  const addedAt = (i.now?.() ?? new Date()).toISOString()
  await i.store.put(i.userId, { ciphertext: encryptForUser(i.secret, AI_KEY_PURPOSE, i.userId, i.key), last4: last4(i.key), added_at: addedAt })
  return { last4: last4(i.key), addedAt }
}

/** "Test key": checks the stored key. Never returns it. */
export async function testStoredKey(i: { userId: string; secret: string | null; store: KeyStore; verify: (key: string) => Promise<KeyCheck> }): Promise<{ ok: boolean; message: string }> {
  const row = await i.store.get(i.userId)
  const key = row && i.secret ? decryptForUser(i.secret, AI_KEY_PURPOSE, i.userId, row.ciphertext) : null
  if (!key) return { ok: false, message: 'No readable key is stored. Add it again.' }
  const r = await i.verify(key)
  return r.ok ? { ok: true, message: 'The key works.' } : { ok: false, message: KEY_CHECK_MESSAGES[r.reason] }
}
