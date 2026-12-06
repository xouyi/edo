import { describe, expect, mock, test } from 'bun:test'
import type { Question } from '@edo/format'
import { gradeChoice, publicQuestion, questionsOf } from '../server/utils/quizgrade'
import { evaluateAnswer } from '../server/utils/review'

const single: Question = { id: 's', type: 'single', prompt: 'p', options: ['a', 'b', 'c'], answer: 1, explanation: 'why' }
const multi: Question = { id: 'm', type: 'multi', prompt: 'p', options: ['a', 'b', 'c', 'd'], answer: [0, 2] }
const open: Question = { id: 'o', type: 'open', prompt: 'p', answer: 'reference' }

describe('gradeChoice', () => {
  test('single', () => {
    expect(gradeChoice(single as never, 1)).toEqual({ correct: true })
    expect(gradeChoice(single as never, 0)).toEqual({ correct: false })
  })
  test('single rejects out-of-range and non-integer answers', () => {
    for (const bad of [-1, 3, 1.5, '1', null, undefined, [1]]) expect(gradeChoice(single as never, bad)).toBeNull()
  })
  test('multi: exact set, any order', () => {
    expect(gradeChoice(multi as never, [2, 0])).toEqual({ correct: true })
    expect(gradeChoice(multi as never, [0])).toEqual({ correct: false })
    expect(gradeChoice(multi as never, [0, 1, 2])).toEqual({ correct: false })
  })
  test('multi rejects wrong length, range, duplicates and shape', () => {
    for (const bad of [[], [0, 1, 2, 3, 0], [4], [-1], [0, 0], 0, 'x', [0.5]]) expect(gradeChoice(multi as never, bad)).toBeNull()
  })
})

describe('what the browser sees', () => {
  test('no answers or explanations before answering', () => {
    for (const q of [single, multi, open]) {
      const p = JSON.stringify(publicQuestion(q))
      expect(p).not.toContain('answer')
      expect(p).not.toContain('explanation')
      expect(p).not.toContain('reference')
    }
  })
  test('questionsOf drops invalid entries', () => {
    expect(questionsOf({ questions: [single, { id: 'x', type: 'single' }] })).toHaveLength(1)
    expect(questionsOf(null)).toEqual([])
  })
})

describe('evaluateAnswer', () => {
  const ai = (create: unknown) => ({ client: { messages: { create } } as never, model: 'm' })
  const reply = (obj: unknown) => mock(async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(obj) }] }))

  test('choice questions never call Claude', async () => {
    const create = mock(async () => ({}))
    expect(await evaluateAnswer(single, 1, undefined, ai(create))).toMatchObject({ status: 'graded', result: 'correct' })
    expect(await evaluateAnswer(single, 0, undefined, ai(create))).toMatchObject({ status: 'graded', result: 'incorrect' })
    expect(await evaluateAnswer(single, 9, undefined, ai(create))).toEqual({ status: 'invalid' })
    expect(create).not.toHaveBeenCalled()
  })
  test('open: graded by Claude', async () => {
    const create = reply({ grade: 'partial', feedback: 'Eksik: x' })
    expect(await evaluateAnswer(open, 'my answer', undefined, ai(create))).toEqual({ status: 'graded', result: 'partial', feedback: 'Eksik: x' })
    expect(create).toHaveBeenCalledTimes(1)
  })
  test('open: falls back to self-grading without a key, or when the call fails', async () => {
    expect(await evaluateAnswer(open, 'a', undefined, null)).toEqual({ status: 'self_grade' })
    const boom = mock(async () => { throw new Error('network') })
    expect(await evaluateAnswer(open, 'a', undefined, ai(boom))).toEqual({ status: 'self_grade' })
    const junk = reply({ grade: 'maybe', feedback: '' })
    expect(await evaluateAnswer(open, 'a', undefined, ai(junk))).toEqual({ status: 'self_grade' })
  })
  test('open: a self grade is taken as is, without calling Claude', async () => {
    const create = mock(async () => ({}))
    expect(await evaluateAnswer(open, 'a', 'correct', ai(create))).toEqual({ status: 'graded', result: 'correct', feedback: null })
    expect(create).not.toHaveBeenCalled()
  })
  test('open: empty or oversized answers are invalid', async () => {
    expect(await evaluateAnswer(open, '   ', undefined, null)).toEqual({ status: 'invalid' })
    expect(await evaluateAnswer(open, 'x'.repeat(2001), undefined, null)).toEqual({ status: 'invalid' })
    expect(await evaluateAnswer(open, 3, undefined, null)).toEqual({ status: 'invalid' })
  })
})
