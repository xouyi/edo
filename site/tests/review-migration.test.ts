import { beforeAll, describe, expect, test } from 'bun:test'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { SUPABASE_STUB } from './helpers/supabase-stub'

const read = (f: string) => readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), 'utf8')
const init = read('20261206000000_init.sql')
const review = read('20261206010000_review_scheduling.sql')

const U = '11111111-1111-1111-1111-111111111111'
const HOUR = 3600_000

async function fresh() {
  const db = new PGlite()
  await db.exec(SUPABASE_STUB)
  await db.exec(init)
  await db.exec(`insert into auth.users (id, email) values ('${U}', 'a@x.test')`)
  await db.exec(`insert into public.projects (user_id, slug, title) values ('${U}', 'proj', 'P')`)
  return db
}
function push(db: PGlite, hash: string, ids: string[]) {
  const quiz = { questions: ids.map((id) => ({ id, type: 'open', prompt: 'p', answer: 'a' })) }
  return db.query('select * from public.edo_push_version($1,$2,$3,$4,$5::jsonb,$6,$7::jsonb,$8::jsonb,$9)', [
    U, 'proj', 'les', hash, JSON.stringify({ title: 'T', summary: 's', minutes: 3 }), 'body', JSON.stringify(quiz), '[]', null,
  ])
}
const cards = async (db: PGlite) =>
  (await db.query<{ question_id: string; due_at: Date | null; active: boolean }>('select question_id, due_at, active from public.quiz_cards order by question_id')).rows
const lessonId = async (db: PGlite) => (await db.query<{ id: string }>('select id from public.lessons')).rows[0]!.id

describe('review_scheduling migration (applied after init)', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await fresh()
    await db.exec(review)
  })

  test('new cards are unscheduled and never due', async () => {
    await push(db, 'a'.repeat(64), ['q1', 'q2'])
    expect((await cards(db)).map((c) => c.due_at)).toEqual([null, null])
    const due = await db.query('select 1 from public.quiz_cards where active and due_at is not null and due_at <= now()')
    expect(due.rows).toHaveLength(0)
  })

  test('reading does not schedule; marking the lesson done schedules for the next day', async () => {
    const id = await lessonId(db)
    await db.query(`insert into public.progress (user_id, lesson_id, status) values ($1, $2, 'reading')`, [U, id])
    expect((await cards(db)).every((c) => c.due_at === null)).toBe(true)
    const before = Date.now()
    await db.query(`update public.progress set status = 'done' where lesson_id = $1`, [id])
    for (const c of await cards(db)) {
      const ms = c.due_at!.getTime() - before
      expect(ms).toBeGreaterThan(23 * HOUR)
      expect(ms).toBeLessThan(25 * HOUR)
    }
  })

  test('marking done again leaves scheduled cards alone, schedules only new ones', async () => {
    const id = await lessonId(db)
    await db.query(`update public.quiz_cards set due_at = now() + interval '9 days', interval_days = 9, reps = 3 where question_id = 'q1'`)
    await push(db, 'b'.repeat(64), ['q1', 'q2', 'q3'])
    expect((await cards(db)).find((c) => c.question_id === 'q3')!.due_at).toBeNull()
    await db.query(`update public.progress set status = 'done', finished_at = now() where lesson_id = $1`, [id])
    const c = await cards(db)
    expect(c.find((x) => x.question_id === 'q3')!.due_at).not.toBeNull()
    const q1 = c.find((x) => x.question_id === 'q1')!.due_at!.getTime() - Date.now()
    expect(q1).toBeGreaterThan(8.9 * 24 * HOUR)
  })

  test('a card with progress already at interval_days uses that interval', async () => {
    const id = await lessonId(db)
    await db.query(`update public.quiz_cards set due_at = null, interval_days = 3 where question_id = 'q2'`)
    await db.query(`update public.progress set status = 'done' where lesson_id = $1`, [id])
    const q2 = (await cards(db)).find((x) => x.question_id === 'q2')!.due_at!.getTime() - Date.now()
    expect(q2).toBeGreaterThan(2.9 * 24 * HOUR)
  })

  test('inactive cards stay out of the due index query', async () => {
    await push(db, 'c'.repeat(64), ['q1'])
    const c = await cards(db)
    expect(c.filter((x) => !x.active).length).toBeGreaterThan(0)
    await db.query(`update public.quiz_cards set due_at = now() - interval '1 day'`)
    const due = await db.query(`select question_id from public.quiz_cards where active and due_at is not null and due_at <= now()`)
    expect(due.rows).toEqual([{ question_id: 'q1' }])
  })
})

describe('review_scheduling migration on existing data', () => {
  test('backfills: unfinished lessons wait, finished lessons are due a day after finishing', async () => {
    const db = await fresh()
    await push(db, 'a'.repeat(64), ['q1'])
    await db.query(`insert into public.lessons (user_id, project_id, slug, title) select $1, id, 'other', 'O' from public.projects`, [U])
    const other = (await db.query<{ id: string }>(`select id from public.lessons where slug = 'other'`)).rows[0]!.id
    await db.query(`insert into public.quiz_cards (user_id, lesson_id, question_id) values ($1, $2, 'z1')`, [U, other])
    await db.query(`insert into public.progress (user_id, lesson_id, status, finished_at) values ($1, $2, 'done', now() - interval '5 days')`, [U, other])
    await db.exec(review)
    const c = await cards(db)
    expect(c.find((x) => x.question_id === 'q1')!.due_at).toBeNull()
    const z = c.find((x) => x.question_id === 'z1')!.due_at!.getTime() - Date.now()
    expect(z).toBeLessThan(-3.9 * 24 * HOUR)
  })
})
