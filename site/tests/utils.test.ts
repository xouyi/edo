import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { API_KEY_FORMAT, apiKeyPrefix, generateApiKey, hashApiKey, parseBearer, safeEqualHex } from '../server/utils/apikey'
import { isAllowedEmail, parseAllowList } from '../server/utils/allowlist'
import { createRateLimiter } from '../server/utils/ratelimit'
import { PushError, storagePath, verifyManifestFiles } from '../server/utils/push'
import { FORMAT_VERSION, lessonManifestSchema, type LessonManifest } from '@edo/format'

describe('api keys', () => {
  test('format, entropy and hashing', () => {
    const a = generateApiKey()
    const b = generateApiKey()
    expect(a).toMatch(API_KEY_FORMAT)
    expect(a.length).toBeGreaterThanOrEqual(36)
    expect(a).not.toBe(b)
    expect(hashApiKey(a)).toBe(createHash('sha256').update(a).digest('hex'))
    expect(apiKeyPrefix(a)).toBe(a.slice(0, 10))
  })
  test('uses every base62 class', () => {
    const all = Array.from({ length: 50 }, generateApiKey).join('')
    expect(all).toMatch(/[0-9]/)
    expect(all).toMatch(/[A-Z]/)
    expect(all).toMatch(/[a-z]/)
  })
  test('parseBearer', () => {
    const k = generateApiKey()
    expect(parseBearer(`Bearer ${k}`)).toBe(k)
    expect(parseBearer(`bearer ${k}`)).toBe(k)
    expect(parseBearer(k)).toBeNull()
    expect(parseBearer('Bearer edo_short')).toBeNull()
    expect(parseBearer('Bearer sk-abc')).toBeNull()
    expect(parseBearer(undefined)).toBeNull()
  })
  test('safeEqualHex', () => {
    expect(safeEqualHex('ab', 'ab')).toBe(true)
    expect(safeEqualHex('ab', 'ac')).toBe(false)
    expect(safeEqualHex('ab', 'abc')).toBe(false)
  })
})

describe('allow-list', () => {
  test('fails closed', () => {
    expect(parseAllowList(undefined)).toEqual([])
    expect(parseAllowList('')).toEqual([])
    expect(parseAllowList(' , ')).toEqual([])
    expect(isAllowedEmail('a@b.c', [])).toBe(false)
    expect(isAllowedEmail(undefined, ['a@b.c'])).toBe(false)
  })
  test('case-insensitive match, no substring match', () => {
    const l = parseAllowList('Me@Example.com, you@example.com')
    expect(isAllowedEmail('me@example.COM', l)).toBe(true)
    expect(isAllowedEmail('xme@example.com', l)).toBe(false)
    expect(isAllowedEmail('me@example.com.evil.io', l)).toBe(false)
  })
})

describe('rate limiter', () => {
  test('limits per id per window', () => {
    let t = 0
    const check = createRateLimiter(2, 1000, () => t)
    expect(check('a').ok).toBe(true)
    expect(check('a').ok).toBe(true)
    const r = check('a')
    expect(r.ok).toBe(false)
    expect(r.retryAfterSec).toBe(1)
    expect(check('b').ok).toBe(true)
    t = 1000
    expect(check('a').ok).toBe(true)
  })
})

function manifestFor(files: { path: string; data: Uint8Array; contentType?: string; sha?: string }[]): LessonManifest {
  return lessonManifestSchema.parse({
    formatVersion: FORMAT_VERSION,
    contentHash: 'a'.repeat(64),
    frontmatter: { title: 't', summary: 's', minutes: 3, created: '2026-01-01' },
    body: 'hello',
    quiz: null,
    files: files.map((f) => ({
      path: f.path,
      sha256: f.sha ?? createHash('sha256').update(f.data).digest('hex'),
      size: f.data.byteLength,
      contentType: f.contentType ?? 'image/png',
    })),
  })
}
const png = new Uint8Array([1, 2, 3, 4])

function code(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    if (e instanceof PushError) return e.code
    throw e
  }
  return 'ok'
}

describe('verifyManifestFiles', () => {
  test('accepts matching files', () => {
    const m = manifestFor([{ path: 'assets/a.png', data: png }])
    const out = verifyManifestFiles(m, [{ name: 'assets/a.png', data: png }])
    expect(out.get('assets/a.png')).toBe(png)
    expect(code(() => verifyManifestFiles(manifestFor([]), []))).toBe('ok')
  })
  test('rejects missing, unlisted, duplicate, wrong size and wrong hash', () => {
    const m = manifestFor([{ path: 'assets/a.png', data: png }])
    expect(code(() => verifyManifestFiles(m, []))).toBe('missing_file')
    expect(code(() => verifyManifestFiles(m, [{ name: 'assets/a.png', data: png }, { name: 'assets/x.png', data: png }]))).toBe('unlisted_file')
    expect(code(() => verifyManifestFiles(m, [{ name: 'assets/a.png', data: png }, { name: 'assets/a.png', data: png }]))).toBe('duplicate_file')
    expect(code(() => verifyManifestFiles(m, [{ name: 'assets/a.png', data: new Uint8Array([1, 2, 3]) }]))).toBe('size_mismatch')
    expect(code(() => verifyManifestFiles(m, [{ name: 'assets/a.png', data: new Uint8Array([9, 9, 9, 9]) }]))).toBe('hash_mismatch')
  })
  test('rejects a content type that does not match the extension', () => {
    const m = manifestFor([{ path: 'assets/a.png', data: png, contentType: 'text/html' }])
    expect(code(() => verifyManifestFiles(m, [{ name: 'assets/a.png', data: png }]))).toBe('content_type_mismatch')
  })
  test('rejects unsupported extensions', () => {
    const m = manifestFor([{ path: 'assets/a.exe', data: png, contentType: 'application/x-msdownload' }])
    expect(code(() => verifyManifestFiles(m, [{ name: 'assets/a.exe', data: png }]))).toBe('unsupported_type')
  })
  test('rejects manifests that list a path twice', () => {
    const m = manifestFor([{ path: 'assets/a.png', data: png }, { path: 'assets/a.png', data: png }])
    expect(code(() => verifyManifestFiles(m, [{ name: 'assets/a.png', data: png }]))).toBe('duplicate_file')
  })
})

describe('storagePath', () => {
  test('is content addressed and keeps the extension', () => {
    const p = storagePath('u1', 'proj', 'les', { path: 'html/Demo.HTML', sha256: 'f'.repeat(64) })
    expect(p).toBe(`u1/proj/les/${'f'.repeat(64)}.html`)
  })
})

import { parseRange } from '../server/utils/range'
describe('parseRange', () => {
  test('forms', () => {
    expect(parseRange(undefined, 100)).toBeNull()
    expect(parseRange('bytes=0-9', 100)).toEqual({ start: 0, end: 9 })
    expect(parseRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange('bytes=50-500', 100)).toEqual({ start: 50, end: 99 })
    expect(parseRange('bytes=100-', 100)).toBe('invalid')
    expect(parseRange('bytes=9-2', 100)).toBe('invalid')
    expect(parseRange('items=1-2', 100)).toBeNull()
  })
})
