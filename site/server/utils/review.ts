import type { SessionUser } from './session'
import type { Question } from '@edo/format'
import { gradeOpenAnswer, LIMITS, type ClaudeClient } from './ai'
import { gradeChoice, revealOf, type OpenGrade } from './quizgrade'
import { dueDate, GRADE_SCORE, gradeFor, schedule, shouldOpenQuizMiss } from './srs'

export type SelfGrade = 'correct' | 'partial' | 'incorrect'

export type Evaluation =
  | { status: 'graded'; result: OpenGrade; feedback: string | null }
  | { status: 'self_grade' }
  | { status: 'invalid' }

/**
 * Grades one answer. Choice questions are graded locally; open questions by Claude, falling back
 * to the learner's own verdict when Claude is not configured, over its limit, or fails.
 */
export async function evaluateAnswer(
  q: Question,
  answer: unknown,
  selfGrade: SelfGrade | undefined,
  ai: { client: ClaudeClient; model: string } | null,
): Promise<Evaluation> {
  if (q.type !== 'open') {
    const g = gradeChoice(q, answer)
    return g ? { status: 'graded', result: g.correct ? 'correct' : 'incorrect', feedback: null } : { status: 'invalid' }
  }
  if (typeof answer !== 'string' || !answer.trim() || answer.length > LIMITS.openAnswerChars) return { status: 'invalid' }
  if (selfGrade) return { status: 'graded', result: selfGrade, feedback: null }
  if (!ai) return { status: 'self_grade' }
  try {
    const r = await gradeOpenAnswer(ai.client, ai.model, q, answer.trim())
    return { status: 'graded', result: r.grade, feedback: r.feedback }
  } catch (e) {
    console.error('[ai] grading failed, falling back to self-grading:', (e as Error)?.name)
    return { status: 'self_grade' }
  }
}

interface CardRow {
  id: string
  question_id: string
  due_at: string | null
  interval_days: number
  ease: number
  reps: number
  lapses: number
}

/** The card for a question, created unscheduled (due_at null) if the push did not make one. */
export async function ensureCard(user: SessionUser, lessonId: string, questionId: string): Promise<CardRow> {
  const cols = 'id, question_id, due_at, interval_days, ease, reps, lapses'
  const found = await user.db.from('quiz_cards').select(cols).eq('lesson_id', lessonId).eq('question_id', questionId).maybeSingle()
  if (found.error) throw found.error
  if (found.data) return found.data as CardRow
  const ins = await user.db.from('quiz_cards').insert({ user_id: user.id, lesson_id: lessonId, question_id: questionId, due_at: null }).select(cols).single()
  if (ins.error) throw ins.error
  return ins.data as CardRow
}

const DUPLICATE_WINDOW_MS = 5000

/**
 * Records a graded review: review row, new schedule, and the quiz_miss feedback rule.
 * A card whose lesson is not finished yet (due_at null) keeps its SM-2 state but stays unscheduled;
 * finishing the lesson schedules it (see the review_scheduling migration).
 */
export async function recordReview(
  user: SessionUser,
  p: { lessonId: string; lessonVersion: number; card: CardRow; question: Question; answer: unknown; result: OpenGrade },
) {
  const grade = gradeFor(p.result)
  const next = schedule({ intervalDays: p.card.interval_days, ease: p.card.ease, reps: p.card.reps, lapses: p.card.lapses }, grade)
  const dueAt = p.card.due_at === null ? null : dueDate(new Date(), next.intervalDays).toISOString()

  // A retry or double tap lands seconds after the first submit: count it once.
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString()
  const dup = await user.db.from('quiz_reviews').select('id').eq('card_id', p.card.id).eq('user_id', user.id).gte('created_at', since).limit(1)
  if (dup.error) throw dup.error
  if (dup.data?.length) {
    const cur = await user.db.from('quiz_cards').select('due_at').eq('id', p.card.id).single()
    if (cur.error) throw cur.error
    return { dueAt: cur.data.due_at as string | null }
  }

  const rev = await user.db.from('quiz_reviews').insert({
    user_id: user.id,
    card_id: p.card.id,
    version: p.lessonVersion,
    answer: p.answer ?? null,
    correct: p.result === 'correct',
    grade: GRADE_SCORE[grade],
  })
  if (rev.error) throw rev.error
  const upd = await user.db
    .from('quiz_cards')
    .update({ interval_days: next.intervalDays, ease: next.ease, reps: next.reps, lapses: next.lapses, due_at: dueAt })
    .eq('id', p.card.id)
    .eq('user_id', user.id)
  if (upd.error) throw upd.error

  if (grade === 'again') {
    const [wrong, open] = await Promise.all([
      user.db.from('quiz_reviews').select('id', { count: 'exact', head: true }).eq('card_id', p.card.id).eq('grade', GRADE_SCORE.again),
      user.db.from('feedback').select('id', { count: 'exact', head: true }).eq('lesson_id', p.lessonId).eq('kind', 'quiz_miss').eq('quote', p.question.prompt).is('resolved_at', null),
    ])
    if (wrong.error) throw wrong.error
    if (open.error) throw open.error
    if (shouldOpenQuizMiss(wrong.count ?? 0, (open.count ?? 0) > 0)) {
      const fb = await user.db.from('feedback').insert({
        user_id: user.id,
        lesson_id: p.lessonId,
        version: p.lessonVersion,
        kind: 'quiz_miss',
        quote: p.question.prompt,
        comment: 'This question was answered wrong in several reviews; the lesson may not explain the topic well enough.',
      })
      if (fb.error) throw fb.error
    }
  }
  return { dueAt }
}

/** Shared by the quiz tab and the review page: evaluate, record, and build the response. */
export async function answerQuestion(
  user: SessionUser,
  p: { lessonId: string; lessonVersion: number; question: Question; answer: unknown; selfGrade?: SelfGrade },
) {
  const ev = await evaluateAnswer(p.question, p.answer, p.selfGrade, await graderFor(user))
  if (ev.status === 'invalid') throw createError({ statusCode: 400, statusMessage: 'invalid answer' })
  const reveal = revealOf(p.question)
  if (ev.status === 'self_grade') return { recorded: false as const, selfGrade: true as const, ...reveal }
  const card = await ensureCard(user, p.lessonId, p.question.id)
  const { dueAt } = await recordReview(user, { lessonId: p.lessonId, lessonVersion: p.lessonVersion, card, question: p.question, answer: p.answer, result: ev.result })
  return { recorded: true as const, selfGrade: false as const, result: ev.result, feedback: ev.feedback, dueAt, ...reveal }
}
