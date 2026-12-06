export type ReviewGrade = 'again' | 'hard' | 'good'

export interface CardState {
  intervalDays: number
  ease: number
  reps: number
  lapses: number
}

export const MIN_EASE = 1.3
export const MAX_INTERVAL_DAYS = 365

/** Value stored in `quiz_reviews.grade` (SM-2 style 0..5 scale). */
export const GRADE_SCORE: Record<ReviewGrade, number> = { again: 1, hard: 3, good: 4 }

/** Question outcome -> review grade. */
export function gradeFor(result: 'correct' | 'partial' | 'incorrect'): ReviewGrade {
  return result === 'correct' ? 'good' : result === 'partial' ? 'hard' : 'again'
}

/**
 * SM-2 style scheduling. `reps` counts consecutive passes since the last lapse.
 *
 * - again: lapse. interval = 1 day, reps = 0, lapses + 1, ease - 0.20 (floor 1.3).
 * - hard:  pass, but ease - 0.15 (floor 1.3). reps 0 -> 1 day; otherwise interval * 1.2 (at least +1 day). reps + 1.
 * - good:  pass, ease unchanged. reps 0 -> 1 day, reps 1 -> 3 days, then interval * ease (at least +1 day). reps + 1.
 *
 * Intervals are whole days, capped at 365. Pure: the caller computes due_at as `now + intervalDays`.
 */
export function schedule(card: CardState, grade: ReviewGrade): CardState {
  if (grade === 'again') {
    return { intervalDays: 1, ease: roundEase(Math.max(MIN_EASE, card.ease - 0.2)), reps: 0, lapses: card.lapses + 1 }
  }
  const ease = grade === 'hard' ? Math.max(MIN_EASE, card.ease - 0.15) : card.ease
  const prev = Math.max(1, card.intervalDays)
  let days: number
  if (card.reps === 0) days = 1
  else if (grade === 'hard') days = Math.max(prev + 1, Math.round(prev * 1.2))
  else if (card.reps === 1) days = 3
  else days = Math.max(prev + 1, Math.round(prev * card.ease))
  return { intervalDays: Math.min(MAX_INTERVAL_DAYS, days), ease: roundEase(ease), reps: card.reps + 1, lapses: card.lapses }
}

function roundEase(e: number): number {
  return Math.round(e * 100) / 100
}

export function dueDate(now: Date, intervalDays: number): Date {
  return new Date(now.getTime() + intervalDays * 86_400_000)
}

/** Opens a `quiz_miss` feedback once a question has been answered wrong twice, unless one is already open. */
export function shouldOpenQuizMiss(wrongCount: number, hasOpenMiss: boolean): boolean {
  return wrongCount >= 2 && !hasOpenMiss
}
export const REVIEW_SESSION_SIZE = 20
