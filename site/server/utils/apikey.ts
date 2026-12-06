import { createHash, randomInt, timingSafeEqual } from 'node:crypto'

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
export const API_KEY_RANDOM_CHARS = 40
export const API_KEY_FORMAT = /^edo_[0-9A-Za-z]{32,128}$/

/** `edo_` + 40 base62 characters from the CSPRNG (randomInt is unbiased). */
export function generateApiKey(): string {
  let s = ''
  for (let i = 0; i < API_KEY_RANDOM_CHARS; i++) s += BASE62[randomInt(BASE62.length)]
  return `edo_${s}`
}

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

/** Short, non-secret label shown in Settings, e.g. `edo_aB3dE9…`. */
export function apiKeyPrefix(key: string): string {
  return key.slice(0, 10)
}

/** Extracts a well-formed key from an `Authorization` header, or null. */
export function parseBearer(header: string | null | undefined): string | null {
  if (!header) return null
  const m = /^Bearer\s+(\S+)$/i.exec(header.trim())
  return m && API_KEY_FORMAT.test(m[1]!) ? m[1]! : null
}

/** Constant-time comparison of two hex digests. */
export function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8')
  const y = Buffer.from(b, 'utf8')
  return x.length === y.length && timingSafeEqual(x, y)
}
