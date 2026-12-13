import { describe, expect, mock, test } from 'bun:test'
import { MemoryDb } from '../dev/fixture/db'
import { createToolExecutor, type ToolContext } from '../server/utils/tutortools'
import type { LessonContext } from '../server/utils/ai'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

function seed() {
  const rows: Record<string, any[]> = { projects: [], lessons: [], lesson_versions: [], feedback: [] }
  const add = (user: string, pslug: string, lslug: string, title: string, body: string, tags: string[] = []) => {
    let p = rows.projects!.find((x) => x.user_id === user && x.slug === pslug)
    if (!p) rows.projects!.push((p = { id: crypto.randomUUID(), user_id: user, slug: pslug, title: pslug, language: 'en' }))
    const vid = crypto.randomUUID()
    const l = { id: crypto.randomUUID(), user_id: user, project_id: p.id, slug: lslug, title, summary: `About ${title}`, tags, current_version_id: vid, version: 1, updated_at: new Date().toISOString() }
    rows.lessons!.push(l)
    rows.lesson_versions!.push({ id: vid, user_id: user, lesson_id: l.id, version: 1, body })
    return l
  }
  const current = add(A, 'proj', 'raft-elections', 'Raft elections', 'Leaders are chosen by votes. Terms count elections.', ['consensus'])
  add(A, 'proj', 'log-replication', 'Log replication', 'The leader copies entries. A follower rejects stale terms.', ['raft'])
  add(A, 'other', 'caching', 'Caching', 'Nothing about consensus voting here... wait, voting appears once.')
  add(B, 'secret', 'private-notes', 'Private raft notes', 'SECRET-OF-USER-B raft leaders votes', ['raft'])
  return { db: new MemoryDb(rows), rows, current }
}

const lessonCtx: LessonContext = { title: 'Raft elections', summary: 's', body: 'b', questions: [] }

function ctx(over: Partial<ToolContext> = {}) {
  const s = seed()
  const sealed: unknown[] = []
  const create = mock(async () => ({
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: JSON.stringify({ questions: [{ type: 'single', prompt: 'P?', options: ['a', 'b', 'c'], answer_indexes: [1], answer_text: '', explanation: 'because' }] }) }],
  }))
  const c: ToolContext = {
    db: s.db, userId: A, owner: true, lessonId: s.current.id, version: 1, context: lessonCtx,
    claude: { client: { messages: { create } } as never, model: 'm' },
    seal: (q) => { sealed.push(q); return 'SEALED-TOKEN' },
    ...over,
  }
  return { ...s, c, exec: createToolExecutor(c), sealed, create }
}

describe('search_lessons', () => {
  test('finds lessons across projects by title, tags and body, with excerpts', async () => {
    const { exec } = ctx()
    const r = await exec.execute('search_lessons', { query: 'raft' })
    expect(r.ok).toBe(true)
    expect(r.content).toContain('log-replication')
    expect(r.content).toContain('/projects/proj/log-replication')
    expect(r.ui).toMatchObject({ kind: 'lessons' })
    const byBody = await exec.execute('search_lessons', { query: 'follower stale' })
    expect(byBody.content).toContain('log-replication')
    expect(byBody.content).toMatch(/excerpt/)
  })
  test('loads bodies only for the top matches when metadata matches fill the result', async () => {
    const { exec, rows, c } = ctx()
    for (let i = 0; i < 20; i++) rows.lessons!.push({ id: crypto.randomUUID(), user_id: A, project_id: rows.projects![0].id, slug: `zeta-${i}`, title: `Zeta ${i}`, summary: 's', tags: [], current_version_id: crypto.randomUUID(), version: 1, updated_at: new Date().toISOString() })
    const asked = new Set<string>()
    const from = c.db.from.bind(c.db)
    c.db.from = ((t: string) => {
      const q = from(t as never) as any
      if (t !== 'lesson_versions') return q
      const sel = q.select.bind(q)
      q.select = (...a: unknown[]) => {
        const r = sel(...a)
        const inn = r.in.bind(r)
        r.in = (col: string, ids: string[]) => { ids.forEach((i) => asked.add(i)); return inn(col, ids) }
        return r
      }
      return q
    }) as never
    const r = await exec.execute('search_lessons', { query: 'zeta' })
    expect(r.ok).toBe(true)
    expect(asked.size).toBeGreaterThan(0)
    expect(asked.size).toBeLessThan(rows.lessons!.length - 1)
  })
  test("never returns another user's lessons, even when their text matches best", async () => {
    const { exec } = ctx()
    const r = await exec.execute('search_lessons', { query: 'raft leaders votes private' })
    expect(r.content).not.toContain('private-notes')
    expect(r.content).not.toContain('SECRET-OF-USER-B')
  })
  test('no match and invalid input are explicit', async () => {
    const { exec } = ctx()
    expect((await exec.execute('search_lessons', { query: 'zzzzqqq' })).summary).toMatch(/No matching/)
    expect((await exec.execute('search_lessons', { query: '' })).ok).toBe(false)
    expect((await exec.execute('search_lessons', {})).ok).toBe(false)
  })
})

describe('read_lesson', () => {
  test('reads the current text of one of the owner\'s lessons, wrapped as untrusted content', async () => {
    const { exec } = ctx()
    const r = await exec.execute('read_lesson', { project: 'proj', lesson: 'log-replication' })
    expect(r.ok).toBe(true)
    expect(r.content).toContain('A follower rejects stale terms')
    expect(r.content).toMatch(/untrusted/)
    expect(await exec.label('read_lesson', { project: 'proj', lesson: 'log-replication' })).toContain('Log replication')
  })
  test("another user's lesson is simply not there", async () => {
    const { exec } = ctx()
    const r = await exec.execute('read_lesson', { project: 'secret', lesson: 'private-notes' })
    expect(r.ok).toBe(false)
    expect(r.content).not.toContain('SECRET')
    expect(await exec.label('read_lesson', { project: 'secret', lesson: 'private-notes' })).toBe('Reading a lesson…')
  })
  test('slugs are validated (no path tricks)', async () => {
    const { exec } = ctx()
    expect((await exec.execute('read_lesson', { project: '../x', lesson: 'a' })).ok).toBe(false)
  })
  test('long lessons are cut', async () => {
    const { exec, rows } = ctx()
    rows.lesson_versions!.find((v) => v.body.startsWith('The leader'))!.body = 'x'.repeat(50_000)
    const r = await exec.execute('read_lesson', { project: 'proj', lesson: 'log-replication' })
    expect(r.content.length).toBeLessThan(13_000)
    expect(r.content).toContain('[... cut]')
  })
})

describe('save_note and request_lesson', () => {
  test('save_note records feedback on the CURRENT lesson, for the signed-in user, in the text-selection shape', async () => {
    const { exec, rows, current } = ctx()
    const r = await exec.execute('save_note', { kind: 'confused', quote: 'Terms count   elections.', comment: 'unclear what a term is' })
    expect(r.ok).toBe(true)
    expect(r.ui).toMatchObject({ kind: 'note', noteKind: 'confused', text: 'unclear what a term is' })
    expect(rows.feedback).toHaveLength(1)
    expect(rows.feedback![0]).toMatchObject({ user_id: A, lesson_id: current.id, version: 1, kind: 'confused', quote: 'Terms count elections.', comment: 'unclear what a term is' })
    expect((r.ui as { feedbackId: string }).feedbackId).toBe(rows.feedback![0].id)
  })
  test('request_lesson stores a request with a clear prefix, so `edo pull` delivers it', async () => {
    const { exec, rows } = ctx()
    const r = await exec.execute('request_lesson', { topic: 'Joint consensus', why: 'came up with membership changes' })
    expect(r.ok).toBe(true)
    expect(rows.feedback![0]).toMatchObject({ kind: 'request', quote: null })
    expect(rows.feedback![0].comment).toBe('[New lesson requested] Joint consensus. Why: came up with membership changes')
    expect(r.ui).toMatchObject({ kind: 'note', request: true })
  })
  test('invalid kinds and empty notes are rejected and write nothing', async () => {
    const { exec, rows } = ctx()
    expect((await exec.execute('save_note', { kind: 'quiz_miss', quote: 'x', comment: '' })).ok).toBe(false)
    expect((await exec.execute('save_note', { kind: 'note', quote: '', comment: '  ' })).ok).toBe(false)
    expect((await exec.execute('request_lesson', { topic: '', why: '' })).ok).toBe(false)
    expect(rows.feedback).toHaveLength(0)
  })
  test('a database failure surfaces as an error, never as a success', async () => {
    const { c } = ctx()
    const broken = createToolExecutor({ ...c, db: { from: () => ({ insert: () => ({ select: () => ({ single: async () => ({ data: null, error: new Error('rls') }) }) }) }) } })
    await expect(broken.execute('save_note', { kind: 'note', quote: '', comment: 'x' })).rejects.toThrow('rls')
  })
  test('at most three notes per reply', async () => {
    const { exec, rows } = ctx()
    for (let i = 0; i < 5; i++) await exec.execute('save_note', { kind: 'note', quote: '', comment: `n${i}` })
    expect(rows.feedback).toHaveLength(3)
  })
})

describe('quiz_me', () => {
  test('makes one question, sealed: the browser gets the public part only', async () => {
    const { exec, sealed, create } = ctx()
    const r = await exec.execute('quiz_me', { focus: 'terms' })
    expect(r.ok).toBe(true)
    expect(sealed).toHaveLength(1)
    const ui = r.ui as { kind: string; question: Record<string, unknown> }
    expect(ui.kind).toBe('quiz')
    expect(ui.question.practiceId).toBe('SEALED-TOKEN')
    expect(ui.question.options).toEqual(['a', 'b', 'c'])
    expect(JSON.stringify(ui)).not.toContain('because')
    expect(JSON.stringify(ui)).not.toContain('answer')
    expect(r.content).not.toContain('because')
    expect((create.mock.calls[0]![0] as { messages: { content: string }[] }).messages[0]!.content).toContain('<focus>terms</focus>')
    expect((await exec.execute('quiz_me', { focus: 'again' })).ok).toBe(false)
  })
})

describe('executor', () => {
  test('unknown tools fail cleanly', async () => {
    const { exec } = ctx()
    expect((await exec.execute('rm_rf', {})).ok).toBe(false)
  })
})
