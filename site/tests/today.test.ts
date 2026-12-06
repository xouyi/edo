import { describe, expect, test } from 'bun:test'
import { addDays, computeStreak, dayKey, lastDays, minutesReadToday, safeZone, type ProgressRow } from '../server/utils/today'

describe('day keys', () => {
  test('the same instant is a different day in different zones', () => {
    const t = '2026-12-06T23:30:00Z'
    expect(dayKey(t, 'UTC')).toBe('2026-12-06')
    expect(dayKey(t, 'Europe/Istanbul')).toBe('2026-12-07')
    expect(dayKey(t, 'America/Los_Angeles')).toBe('2026-12-06')
  })
  test('addDays crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  test('lastDays is oldest first and ends today', () => {
    expect(lastDays('2026-12-06', 3)).toEqual(['2026-12-04', '2026-12-05', '2026-12-06'])
  })
  test('an unknown zone falls back to UTC', () => {
    expect(safeZone('Mars/Olympus')).toBe('UTC')
    expect(safeZone(undefined)).toBe('UTC')
    expect(safeZone('Europe/Berlin')).toBe('Europe/Berlin')
  })
})

describe('streak', () => {
  const days = (...d: string[]) => new Set(d)
  test('counts consecutive days including today', () => {
    expect(computeStreak(days('2026-12-04', '2026-12-05', '2026-12-06'), '2026-12-06')).toEqual({ current: 3, best: 3, activeToday: true })
  })
  test('stays alive until a whole day is missed', () => {
    const r = computeStreak(days('2026-12-04', '2026-12-05'), '2026-12-06')
    expect(r.current).toBe(2)
    expect(r.activeToday).toBe(false)
  })
  test('a missed day ends it', () => {
    expect(computeStreak(days('2026-12-03', '2026-12-04'), '2026-12-06').current).toBe(0)
  })
  test('best is the longest run, not the current one', () => {
    const r = computeStreak(days('2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-12-06'), '2026-12-06')
    expect(r).toEqual({ current: 1, best: 4, activeToday: true })
  })
  test('no activity at all', () => {
    expect(computeStreak(new Set(), '2026-12-06')).toEqual({ current: 0, best: 0, activeToday: false })
  })
})

describe('minutes read today', () => {
  const base: ProgressRow = { minutes: 10, status: 'reading', scroll: 0.5, finishedAt: null, updatedAt: '2026-12-06T09:00:00Z' }
  test('a lesson finished today counts fully', () => {
    expect(minutesReadToday([{ ...base, status: 'done', scroll: 1, finishedAt: '2026-12-06T08:00:00Z' }], '2026-12-06', 'UTC')).toBe(10)
  })
  test('a lesson in progress counts by position', () => {
    expect(minutesReadToday([base], '2026-12-06', 'UTC')).toBe(5)
  })
  test('other days and untouched lessons count nothing', () => {
    const rows: ProgressRow[] = [
      { ...base, updatedAt: '2026-12-05T09:00:00Z' },
      { ...base, status: 'done', finishedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z' },
      { ...base, status: 'unread', updatedAt: null },
    ]
    expect(minutesReadToday(rows, '2026-12-06', 'UTC')).toBe(0)
  })
  test('uses the learner time zone for "today"', () => {
    const r = { ...base, updatedAt: '2026-12-06T22:30:00Z' }
    expect(minutesReadToday([r], '2026-12-07', 'Europe/Istanbul')).toBe(5)
    expect(minutesReadToday([r], '2026-12-07', 'UTC')).toBe(0)
  })
  test('sums lessons and clamps a bad scroll value', () => {
    expect(minutesReadToday([base, { ...base, scroll: 9 }], '2026-12-06', 'UTC')).toBe(15)
  })
})
