import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, migrationFiles } from './helpers/supabase-stub'

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
const CT = 'x'.repeat(60)
let db: PGlite
let lessonA = ''
let lessonB = ''

async function asUser(uid: string | null, fn: () => Promise<void>) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`)
  try { await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) }
}

beforeAll(async () => {
  db = await freshDb(Infinity)
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@x.test'), ('${B}', 'b@x.test')`)
  await db.exec(`insert into edo.projects (user_id, slug, title) values ('${A}', 'p', 'P'), ('${B}', 'p', 'P')`)
  lessonA = (await db.query<any>(`insert into edo.lessons (user_id, project_id, slug, title) select user_id, id, 'l', 'L' from edo.projects where user_id = '${A}' returning id`)).rows[0].id
  lessonB = (await db.query<any>(`insert into edo.lessons (user_id, project_id, slug, title) select user_id, id, 'l', 'L' from edo.projects where user_id = '${B}' returning id`)).rows[0].id
  await db.exec(`insert into edo.user_ai_keys (user_id, ciphertext, last4) values ('${A}', '${CT}', 'abcd')`)
})
afterAll(async () => { await db.close() })

test('the accounts migration is a plain file: no transaction control, nothing for anon', () => {
  const f = migrationFiles().find((x) => x.name === '20261213000000_accounts.sql')!
  expect(f).toBeTruthy()
  expect(f.sql).not.toMatch(/^\s*(begin|commit)\b/im)
  expect(f.sql).not.toMatch(/grant\b[^;]*\bto\b[^;]*\banon\b/i)
})

describe('user_ai_keys', () => {
  test('row-level security is on', async () => {
    const r = await db.query<any>(`select rowsecurity from pg_tables where schemaname = 'edo' and tablename = 'user_ai_keys'`)
    expect(r.rows[0].rowsecurity).toBe(true)
  })
  test('the owner can read who/when/last four, but never the ciphertext', async () => {
    await asUser(A, async () => {
      const r = await db.query<any>(`select user_id, last4, added_at from edo.user_ai_keys`)
      expect(r.rows).toHaveLength(1)
      expect(r.rows[0].last4).toBe('abcd')
      await expect(db.query(`select ciphertext from edo.user_ai_keys`)).rejects.toThrow(/permission denied/)
      await expect(db.query(`select * from edo.user_ai_keys`)).rejects.toThrow(/permission denied/)
      await expect(db.query(`select count(*) from edo.user_ai_keys where ciphertext is not null`)).rejects.toThrow(/permission denied/)
    })
  })
  test('another user sees nothing', async () => {
    await asUser(B, async () => {
      const r = await db.query<any>(`select count(*)::int as n from edo.user_ai_keys`)
      expect(r.rows[0].n).toBe(0)
    })
  })
  test('browser sessions cannot write at all (insert, update, delete), for themselves or others', async () => {
    await asUser(B, async () => {
      await expect(db.exec(`insert into edo.user_ai_keys (user_id, ciphertext, last4) values ('${B}', '${CT}', 'wxyz')`)).rejects.toThrow(/permission denied/)
      await expect(db.exec(`insert into edo.user_ai_keys (user_id, ciphertext, last4) values ('${A}', '${CT}', 'wxyz')`)).rejects.toThrow(/permission denied/)
      await expect(db.exec(`update edo.user_ai_keys set last4 = 'zzzz'`)).rejects.toThrow(/permission denied/)
      await expect(db.exec(`delete from edo.user_ai_keys`)).rejects.toThrow(/permission denied/)
    })
    await asUser(A, async () => {
      await expect(db.exec(`update edo.user_ai_keys set last4 = 'zzzz'`)).rejects.toThrow(/permission denied/)
      await expect(db.exec(`delete from edo.user_ai_keys`)).rejects.toThrow(/permission denied/)
    })
    expect((await db.query<any>(`select last4 from edo.user_ai_keys`)).rows).toEqual([{ last4: 'abcd' }])
  })
  test('anon gets nothing', async () => {
    await db.exec('set role anon')
    try {
      await expect(db.query(`select * from edo.user_ai_keys`)).rejects.toThrow(/permission denied/)
      await expect(db.query(`select last4 from edo.user_ai_keys`)).rejects.toThrow(/permission denied/)
      await expect(db.exec(`insert into edo.user_ai_keys (user_id, ciphertext, last4) values ('${B}', '${CT}', 'wxyz')`)).rejects.toThrow(/permission denied/)
    } finally { await db.exec('reset role') }
    const g = await db.query<any>(`select has_table_privilege('anon', 'edo.user_ai_keys', 'select') as s, has_column_privilege('anon', 'edo.user_ai_keys', 'ciphertext', 'select') as c,
      has_column_privilege('authenticated', 'edo.user_ai_keys', 'ciphertext', 'select') as ac, has_table_privilege('authenticated', 'edo.user_ai_keys', 'insert') as ai`)
    expect(g.rows[0]).toEqual({ s: false, c: false, ac: false, ai: false })
  })
  test('the service role (the server) reads and writes, one row per user, key removed with the account', async () => {
    await db.exec(`set role service_role`)
    try {
      await db.exec(`insert into edo.user_ai_keys (user_id, ciphertext, last4) values ('${B}', '${CT}', 'wxyz')`)
      await expect(db.exec(`insert into edo.user_ai_keys (user_id, ciphertext, last4) values ('${B}', '${CT}', 'wxyz')`)).rejects.toThrow()
      expect((await db.query<any>(`select count(*)::int as n from edo.user_ai_keys`)).rows[0].n).toBe(2)
    } finally { await db.exec('reset role') }
    await db.exec(`insert into auth.users (id, email) values ('33333333-3333-3333-3333-333333333333', 'c@x.test')`)
    await db.exec(`insert into edo.user_ai_keys (user_id, ciphertext, last4) values ('33333333-3333-3333-3333-333333333333', '${CT}', 'cccc')`)
    await db.exec(`delete from auth.users where id = '33333333-3333-3333-3333-333333333333'`)
    expect((await db.query<any>(`select count(*)::int as n from edo.user_ai_keys where last4 = 'cccc'`)).rows[0].n).toBe(0)
  })
  test('constraints: the stored value has a sane size and last4 is four characters', async () => {
    await expect(db.exec(`insert into edo.user_ai_keys (user_id, ciphertext, last4) values (gen_random_uuid(), 'short', 'abcd')`)).rejects.toThrow()
    await expect(db.exec(`insert into edo.user_ai_keys (user_id, ciphertext, last4) values (gen_random_uuid(), '${CT}', 'abc')`)).rejects.toThrow()
  })
})

describe('rows cannot point at someone else\'s lessons or cards', () => {
  test('own lesson works, another user\'s lesson is refused, in every learner table', async () => {
    await asUser(B, async () => {
      await db.exec(`insert into edo.progress (user_id, lesson_id) values ('${B}', '${lessonB}')`)
      await db.exec(`insert into edo.feedback (user_id, lesson_id, version, kind) values ('${B}', '${lessonB}', 1, 'note')`)
      await db.exec(`insert into edo.chat_messages (user_id, lesson_id, version, role, content) values ('${B}', '${lessonB}', 1, 'user', 'hi')`)
      await db.exec(`insert into edo.quiz_cards (user_id, lesson_id, question_id) values ('${B}', '${lessonB}', 'q1')`)
      const rls = /row-level security/
      await expect(db.exec(`insert into edo.progress (user_id, lesson_id) values ('${B}', '${lessonA}')`)).rejects.toThrow(rls)
      await expect(db.exec(`insert into edo.feedback (user_id, lesson_id, version, kind) values ('${B}', '${lessonA}', 1, 'note')`)).rejects.toThrow(rls)
      await expect(db.exec(`insert into edo.chat_messages (user_id, lesson_id, version, role, content) values ('${B}', '${lessonA}', 1, 'user', 'hi')`)).rejects.toThrow(rls)
      await expect(db.exec(`insert into edo.quiz_cards (user_id, lesson_id, question_id) values ('${B}', '${lessonA}', 'q1')`)).rejects.toThrow(rls)
    })
  })
  test('a review needs one of the user\'s own cards; an update cannot re-point a row', async () => {
    const cardA = (await db.query<any>(`insert into edo.quiz_cards (user_id, lesson_id, question_id) values ('${A}', '${lessonA}', 'qa') returning id`)).rows[0].id
    const cardB = (await db.query<any>(`select id from edo.quiz_cards where user_id = '${B}'`)).rows[0].id
    await asUser(B, async () => {
      await db.exec(`insert into edo.quiz_reviews (user_id, card_id, version, correct, grade) values ('${B}', '${cardB}', 1, true, 4)`)
      await expect(db.exec(`insert into edo.quiz_reviews (user_id, card_id, version, correct, grade) values ('${B}', '${cardA}', 1, true, 4)`)).rejects.toThrow(/row-level security/)
      await expect(db.exec(`update edo.progress set lesson_id = '${lessonA}'`)).rejects.toThrow(/row-level security/)
    })
  })
  test('the service role (push, CLI) is unaffected', async () => {
    await db.exec(`set role service_role`)
    try {
      await db.exec(`insert into edo.progress (user_id, lesson_id) values ('${A}', '${lessonA}')`)
    } finally { await db.exec('reset role') }
  })
})
