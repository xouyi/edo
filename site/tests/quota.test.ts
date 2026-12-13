import { describe, expect, test } from 'bun:test'
import { checkPush, enforceCount, enforceFeedback, QuotaError, quotaFromDb, quotaLimits, QUOTA } from '../server/utils/quota'
import { MemoryDb } from '../dev/fixture/db'

const MB = 1024 * 1024
const zero = { projects: 0, lessons: 0, activeKeys: 0, openFeedback: 0, storageBytes: 0 }

describe('limits', () => {
  test('defaults, and one env override for storage', () => {
    expect(quotaLimits({}).storageBytes).toBe(500 * MB)
    expect(quotaLimits({ EDO_QUOTA_STORAGE_MB: '50' }).storageBytes).toBe(50 * MB)
    expect(quotaLimits({ EDO_QUOTA_STORAGE_MB: 'junk' }).storageBytes).toBe(QUOTA.storageBytes)
    expect(quotaLimits({ EDO_QUOTA_STORAGE_MB: '-3' }).storageBytes).toBe(QUOTA.storageBytes)
  })
})

describe('checkPush', () => {
  const p = { newLesson: false, lessonVersions: 1, incomingBytes: 10 }
  test('passes below the limits', () => checkPush(zero, p))
  test('lessons: only a new lesson counts', () => {
    const u = { ...zero, lessons: QUOTA.lessons }
    expect(() => checkPush(u, { ...p, newLesson: true })).toThrow(/300 of 300 lessons/)
    checkPush(u, p)
  })
  test('versions per lesson', () => {
    expect(() => checkPush(zero, { ...p, lessonVersions: QUOTA.versionsPerLesson })).toThrow(/100 of 100 versions of this lesson/)
  })
  test('storage names the use and the limit; exact fit passes', () => {
    const u = { ...zero, storageBytes: 499 * MB }
    expect(() => checkPush(u, { ...p, incomingBytes: 2 * MB })).toThrow(/499 MB of 500 MB/)
    checkPush(u, { ...p, incomingBytes: 1 * MB })
  })
})

describe('errors', () => {
  test('QuotaError is a 413 quota_exceeded', () => {
    const e = new QuotaError('keys', 10)
    expect([e.status, e.code, e.message]).toEqual([413, 'quota_exceeded', 'quota exceeded: 10 of 10 active API keys; revoke one first'])
  })
  test('the SQL refusal maps back; other errors do not', () => {
    expect(quotaFromDb({ code: 'EDQ01', message: 'quota_exceeded:versions' })?.kind).toBe('versions')
    expect(quotaFromDb({ code: 'P0002', message: 'project_not_found' })).toBeNull()
  })
})

describe('count limits', () => {
  const mk = (n: number, extra: Record<string, unknown> = {}) =>
    new MemoryDb({ feedback: Array.from({ length: n }, () => ({ id: crypto.randomUUID(), user_id: 'u', kind: 'note', resolved_at: null, ...extra })) })
  test('feedback: refused at the limit, resolved and quiz_miss rows do not count, owners are exempt', async () => {
    await expect(enforceFeedback(mk(QUOTA.openFeedback), { id: 'u', owner: false })).rejects.toThrow(/open feedback/)
    await enforceFeedback(mk(QUOTA.openFeedback - 1), { id: 'u', owner: false })
    await enforceFeedback(mk(QUOTA.openFeedback, { resolved_at: 'x' }), { id: 'u', owner: false })
    await enforceFeedback(mk(QUOTA.openFeedback, { kind: 'quiz_miss' }), { id: 'u', owner: false })
    await enforceFeedback(mk(QUOTA.openFeedback), { id: 'u', owner: true })
  })
  test('an owner never runs the query', async () => {
    await enforceCount(true, 'keys', () => { throw new Error('ran') })
  })
})
