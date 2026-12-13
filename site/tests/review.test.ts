import { describe, expect, test } from 'bun:test'
import { MemoryDb } from '../dev/fixture/db'
import { recordReview } from '../server/utils/review'

describe('recordReview', () => {
  test('a repeated submit within seconds records and schedules once', async () => {
    const card = { id: 'c1', question_id: 'q1', due_at: '2026-01-01T00:00:00.000Z', interval_days: 0, ease: 2.5, reps: 0, lapses: 0 }
    const db = new MemoryDb({ quiz_cards: [{ ...card, user_id: 'u1', lesson_id: 'l1' }], quiz_reviews: [], feedback: [] })
    const user = { id: 'u1', db } as any
    const p = { lessonId: 'l1', lessonVersion: 1, card, question: { prompt: 'p' } as any, answer: 0, result: 'correct' as const }
    const first = await recordReview(user, p)
    const second = await recordReview(user, p)
    expect(db.rows('quiz_reviews')).toHaveLength(1)
    expect(db.rows('quiz_cards')[0]!.reps).toBe(1)
    expect(second.dueAt).toBe(first.dueAt!)
  })
})
