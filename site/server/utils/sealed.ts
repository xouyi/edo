import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

/**
 * Stateless, tamper-proof tokens: AES-256-GCM over a JSON payload, so the browser can carry data it must not read
 * (the answers of a practice question) between two requests that may be served by different serverless instances.
 * The user id and an expiry are inside the authenticated payload and verified on opening; the purpose is bound as
 * additional authenticated data, so a token minted for one feature is useless for another.
 * Layout (base64url): iv(12) | tag(16) | ciphertext.
 */
export function sealToken(secret: string, purpose: string, userId: string, data: unknown, ttlMs: number, now = Date.now()): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', deriveKey(secret, purpose), iv)
  c.setAAD(Buffer.from(purpose))
  const ct = Buffer.concat([c.update(JSON.stringify({ u: userId, exp: now + ttlMs, d: data }), 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url')
}

/** The sealed data, or null if the token is malformed, tampered with, expired, for another user or another purpose. */
export function openToken<T>(secret: string, purpose: string, userId: string, token: string, now = Date.now()): T | null {
  try {
    const raw = Buffer.from(token, 'base64url')
    if (raw.length < 12 + 16 + 1) return null
    const d = createDecipheriv('aes-256-gcm', deriveKey(secret, purpose), raw.subarray(0, 12))
    d.setAAD(Buffer.from(purpose))
    d.setAuthTag(raw.subarray(12, 28))
    const json = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8')) as { u: string; exp: number; d: T }
    if (json.u !== userId || typeof json.exp !== 'number' || json.exp <= now) return null
    return json.d
  } catch {
    return null
  }
}

function deriveKey(secret: string, purpose: string): Buffer {
  return createHash('sha256').update(`edo:${purpose}:`).update(secret).digest()
}

/**
 * Encrypts a stored secret (for example a user's own Claude API key) for the database. AES-256-GCM under a key derived from
 * `EDO_SECRET` and the purpose; the user id is bound as associated data, so a row copied to another user cannot be decrypted.
 * Unlike a token it has no expiry. Layout (base64url): iv(12) | tag(16) | ciphertext.
 */
export function encryptForUser(secret: string, purpose: string, userId: string, plaintext: string): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', deriveKey(secret, purpose), iv)
  c.setAAD(Buffer.from(`${purpose}:${userId}`))
  const ct = Buffer.concat([c.update(plaintext, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url')
}

/** The plaintext, or null when the value is malformed, tampered with, belongs to another user or purpose, or the secret changed. */
export function decryptForUser(secret: string, purpose: string, userId: string, sealed: string): string | null {
  try {
    const raw = Buffer.from(sealed, 'base64url')
    if (raw.length < 12 + 16 + 1) return null
    const d = createDecipheriv('aes-256-gcm', deriveKey(secret, purpose), raw.subarray(0, 12))
    d.setAAD(Buffer.from(`${purpose}:${userId}`))
    d.setAuthTag(raw.subarray(12, 28))
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8')
  } catch {
    return null
  }
}
