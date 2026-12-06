import { describe, expect, test } from 'bun:test'
import { dueDate, gradeFor, MIN_EASE, schedule, shouldOpenQuizMiss, type CardState } from '../server/utils/srs'

const fresh: CardState = { intervalDays: 0, ease: 2.5, reps: 0, lapses: 0 }

describe('schedule', () => {
  test('good: 1 day, then 3 days, then interval * ease', () => {
    const a = schedule(fresh, 'good')
    expect(a).toEqual({ intervalDays: 1, ease: 2.5, reps: 1, lapses: 0 })
    const b = schedule(a, 'good')
    expect(b.intervalDays).toBe(3)
    const c = schedule(b, 'good')
    expect(c.intervalDays).toBe(8) // round(3 * 2.5)
    expect(schedule(c, 'good').intervalDays).toBe(20)
  })
  test('hard: first review 1 day, later interval * 1.2 (at least +1), ease drops', () => {
    const a = schedule(fresh, 'hard')
    expect(a).toMatchObject({ intervalDays: 1, reps: 1, ease: 2.35 })
    const b = schedule({ intervalDays: 10, ease: 2.5, reps: 4, lapses: 0 }, 'hard')
    expect(b).toMatchObject({ intervalDays: 12, reps: 5, ease: 2.35 })
    expect(schedule({ intervalDays: 1, ease: 2.5, reps: 2, lapses: 0 }, 'hard').intervalDays).toBe(2)
  })
  test('again: resets to 1 day, counts a lapse, lowers ease', () => {
    const r = schedule({ intervalDays: 30, ease: 2.5, reps: 6, lapses: 1 }, 'again')
    expect(r).toEqual({ intervalDays: 1, ease: 2.3, reps: 0, lapses: 2 })
    // after a lapse the ladder starts over: 1 day, then 3
    expect(schedule(r, 'good').intervalDays).toBe(1)
  })
  test('ease never goes below 1.3', () => {
    let c: CardState = { intervalDays: 5, ease: 1.4, reps: 3, lapses: 0 }
    for (let i = 0; i < 5; i++) c = schedule(c, i % 2 ? 'hard' : 'again')
    expect(c.ease).toBe(MIN_EASE)
    expect(schedule({ intervalDays: 5, ease: 1.3, reps: 3, lapses: 0 }, 'good').ease).toBe(1.3)
  })
  test('interval always grows on a pass and is capped', () => {
    expect(schedule({ intervalDays: 2, ease: 1.3, reps: 5, lapses: 0 }, 'good').intervalDays).toBe(3)
    expect(schedule({ intervalDays: 300, ease: 2.5, reps: 9, lapses: 0 }, 'good').intervalDays).toBe(365)
  })
  test('does not mutate its input', () => {
    const c = Object.freeze({ ...fresh })
    expect(() => schedule(c, 'good')).not.toThrow()
  })
})

describe('helpers', () => {
  test('result -> grade', () => {
    expect(gradeFor('correct')).toBe('good')
    expect(gradeFor('partial')).toBe('hard')
    expect(gradeFor('incorrect')).toBe('again')
  })
  test('dueDate adds whole days', () => {
    expect(dueDate(new Date('2026-12-06T10:00:00Z'), 3).toISOString()).toBe('2026-12-09T10:00:00.000Z')
  })
  test('quiz_miss rule: second wrong answer, never a duplicate', () => {
    expect(shouldOpenQuizMiss(1, false)).toBe(false)
    expect(shouldOpenQuizMiss(2, false)).toBe(true)
    expect(shouldOpenQuizMiss(5, false)).toBe(true)
    expect(shouldOpenQuizMiss(2, true)).toBe(false)
  })
})
