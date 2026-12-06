import { describe, expect, test } from 'bun:test'
import { MemoryDb } from '../dev/fixture/db'
import { buildFixture } from '../dev/fixture/data'

// The in-memory stand-in must behave like the query shapes the server routes use.
describe('fixture query builder', () => {
  const mk = () =>
    new MemoryDb({
      items: [
        { id: 'a', n: 3, s: 'x', due: null },
        { id: 'b', n: 1, s: 'y', due: '2026-01-02T00:00:00.000Z' },
        { id: 'c', n: 2, s: 'x', due: '2026-01-01T00:00:00.000Z' },
      ],
    })
  test('filters, orders, limits', async () => {
    const db = mk()
    const r = await db.from('items').select('id').eq('s', 'x').order('n', { ascending: false }).limit(1)
    expect(r.data).toEqual([{ id: 'a' }])
  })
  test('is/not null and range comparisons', async () => {
    const db = mk()
    expect((await db.from('items').select('id').not('due', 'is', null).lte('due', '2026-01-01T12:00:00.000Z')).data).toEqual([{ id: 'c' }])
    expect((await db.from('items').select('id').is('due', null)).data).toEqual([{ id: 'a' }])
  })
  test('head count', async () => {
    const r = await mk().from('items').select('id', { count: 'exact', head: true }).eq('s', 'x')
    expect(r.count).toBe(2)
    expect(r.data).toBeNull()
  })
  test('single and maybeSingle', async () => {
    const db = mk()
    expect((await db.from('items').select('*').eq('id', 'a').single()).data?.n).toBe(3)
    expect((await db.from('items').select('*').eq('id', 'zzz').maybeSingle()).data).toBeNull()
    expect((await db.from('items').select('*').eq('id', 'zzz').single()).error?.code).toBe('PGRST116')
  })
  test('insert returning, update returning, upsert, delete', async () => {
    const db = mk()
    const ins = await db.from('items').insert({ n: 9, s: 'z' }).select('id, n').single()
    expect(ins.data.n).toBe(9)
    expect(typeof ins.data.id).toBe('string')
    const up = await db.from('items').update({ n: 10 }).eq('id', 'a').select('id')
    expect(up.data).toEqual([{ id: 'a' }])
    await db.from('items').upsert({ id: 'a', n: 11 }, { onConflict: 'id' })
    expect((await db.from('items').select('n').eq('id', 'a').single()).data.n).toBe(11)
    await db.from('items').delete().eq('s', 'x')
    expect((await db.from('items').select('id')).data.length).toBe(2)
  })
  test('select does not leak internal rows', async () => {
    const db = mk()
    const r = await db.from('items').select('*').eq('id', 'a').single()
    r.data.n = 99
    expect((await db.from('items').select('n').eq('id', 'a').single()).data.n).toBe(3)
  })
})

describe('fixture data set', () => {
  const { db, files } = buildFixture()
  test('has the variety the design work needs', async () => {
    const lessons = (await db.from('lessons').select('slug, version')).data
    expect(lessons.length).toBeGreaterThanOrEqual(5)
    const progress = (await db.from('progress').select('status')).data.map((p: { status: string }) => p.status)
    expect(progress).toContain('done')
    expect(progress).toContain('reading')
    expect((await db.from('feedback').select('id').is('resolved_at', null)).data.length).toBeGreaterThan(0)
    expect(files.size).toBeGreaterThan(0)
  })
  test('covers all three question types and due cards', async () => {
    const versions = (await db.from('lesson_versions').select('quiz')).data
    const types = new Set(versions.flatMap((v: { quiz: { questions: { type: string }[] } }) => v.quiz.questions.map((q) => q.type)))
    expect([...types].sort()).toEqual(['multi', 'open', 'single'])
    const due = await db.from('quiz_cards').select('id', { count: 'exact', head: true }).not('due_at', 'is', null).lte('due_at', new Date().toISOString())
    expect(due.count).toBeGreaterThanOrEqual(5)
  })
  test('finishing a lesson schedules its cards, like the database trigger', async () => {
    const lesson = (await db.from('lessons').select('id').eq('slug', 'async-context').single()).data
    expect((await db.from('quiz_cards').select('due_at').eq('lesson_id', lesson.id)).data.every((c: { due_at: unknown }) => c.due_at === null)).toBe(true)
    await db.from('progress').upsert({ user_id: 'u', lesson_id: lesson.id, status: 'done' }, { onConflict: 'user_id,lesson_id' })
    expect((await db.from('quiz_cards').select('due_at').eq('lesson_id', lesson.id)).data.every((c: { due_at: unknown }) => typeof c.due_at === 'string')).toBe(true)
  })
})
