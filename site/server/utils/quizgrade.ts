import { questionSchema, type Question } from '@edo/format'

export type OpenGrade = 'correct' | 'partial' | 'incorrect'

/** What the browser may see before answering: no answer, no explanation. */
export type PublicQuestion =
  | { id: string; type: 'single' | 'multi'; prompt: string; options: string[] }
  | { id: string; type: 'open'; prompt: string }

export function publicQuestion(q: Question): PublicQuestion {
  return q.type === 'open' ? { id: q.id, type: 'open', prompt: q.prompt } : { id: q.id, type: q.type, prompt: q.prompt, options: q.options }
}

/** Questions stored on a lesson version; invalid entries (should not exist, the CLI validates) are dropped. */
export function questionsOf(quiz: unknown): Question[] {
  const raw = (quiz as { questions?: unknown[] } | null)?.questions
  if (!Array.isArray(raw)) return []
  return raw.flatMap((q) => {
    const r = questionSchema.safeParse(q)
    return r.success ? [r.data] : []
  })
}

/** Returns null when the answer does not fit the question (wrong shape, out of range, duplicates). */
export function gradeChoice(q: Extract<Question, { type: 'single' | 'multi' }>, answer: unknown): { correct: boolean } | null {
  if (q.type === 'single') {
    if (!Number.isInteger(answer) || (answer as number) < 0 || (answer as number) >= q.options.length) return null
    return { correct: answer === q.answer }
  }
  if (!Array.isArray(answer) || answer.length < 1 || answer.length > q.options.length) return null
  if (!answer.every((a) => Number.isInteger(a) && a >= 0 && a < q.options.length)) return null
  const given = new Set<number>(answer)
  if (given.size !== answer.length) return null
  return { correct: given.size === q.answer.length && q.answer.every((a) => given.has(a)) }
}

/** The part of a question the learner sees after answering. */
export function revealOf(q: Question) {
  return { answer: q.answer, explanation: q.explanation ?? null }
}
