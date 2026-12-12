import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, migrationFiles } from './helpers/supabase-stub'

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
let db: PGlite
let lessonA = ''

async function asUser(uid: string, fn: () => Promise<void>) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false)`)
  try { await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) }
}
const rejects = async (sql: string) => { let err: unknown; try { await db.exec(sql) } catch (e) { err = e } expect(err).toBeTruthy() }

beforeAll(async () => {
  db = await freshDb(Infinity)
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@x.test'), ('${B}', 'b@x.test')`)
  await db.exec(`insert into edo.projects (user_id, slug, title) values ('${A}', 'p', 'P')`)
  const l = await db.query<{ id: string }>(`insert into edo.lessons (user_id, project_id, slug, title) select '${A}', id, 'l', 'L' from edo.projects returning id`)
  lessonA = l.rows[0]!.id
})
afterAll(async () => { await db.close() })

test('the tutor migration is the newest file and has no transaction control (the CLI wraps each file)', () => {
  const files = migrationFiles()
  const last = files.at(-1)!
  expect(last.name).toBe('20261212000000_tutor_agent.sql')
  expect(last.sql).not.toMatch(/^\s*(begin|commit)\b/im)
  expect(last.sql).not.toMatch(/\banon\b.*\bgrant|grant\b[^;]*\bto\b[^;]*\banon\b/i)
})

describe('chat_messages carries quotes, images and tool activity', () => {
  test('existing rows get empty defaults', async () => {
    await db.exec(`insert into edo.chat_messages (user_id, lesson_id, version, role, content) values ('${A}', '${lessonA}', 1, 'user', 'old')`)
    const r = await db.query<any>(`select quotes, images, activity from edo.chat_messages`)
    expect(r.rows[0]).toEqual({ quotes: [], images: [], activity: [] })
  })
  test('the owner stores and reads them back through RLS', async () => {
    await asUser(A, async () => {
      await db.exec(`insert into edo.chat_messages (user_id, lesson_id, version, role, content, quotes, images, activity)
        values ('${A}', '${lessonA}', 1, 'user', '', '["a passage"]', '[{"key":"k.jpg","mediaType":"image/jpeg","size":10}]', '[]')`)
      const r = await db.query<any>(`select quotes, images from edo.chat_messages where content = ''`)
      expect(r.rows[0].quotes).toEqual(['a passage'])
      expect(r.rows[0].images[0].key).toBe('k.jpg')
    })
    await asUser(B, async () => {
      const r = await db.query<any>(`select count(*)::int as n from edo.chat_messages`)
      expect(r.rows[0].n).toBe(0)
    })
  })
  test('shape limits: arrays only, at most 4 images, 8 quotes', async () => {
    await rejects(`insert into edo.chat_messages (user_id, lesson_id, version, role, content, images) values ('${A}', '${lessonA}', 1, 'user', 'x', '{"a":1}')`)
    await rejects(`insert into edo.chat_messages (user_id, lesson_id, version, role, content, images) values ('${A}', '${lessonA}', 1, 'user', 'x', '[1,2,3,4,5]')`)
    await rejects(`insert into edo.chat_messages (user_id, lesson_id, version, role, content, quotes) values ('${A}', '${lessonA}', 1, 'user', 'x', '[1,2,3,4,5,6,7,8,9]')`)
  })
})

describe('chat images in the private edo-assets bucket', () => {
  const obj = (path: string) => `insert into storage.objects (bucket_id, name) values ('edo-assets', '${path}')`

  test('the owner can add and remove objects under <own id>/chat/ only', async () => {
    await asUser(A, async () => {
      await db.exec(obj(`${A}/chat/${lessonA}/1.jpg`))
      const r = await db.query<any>(`select name from storage.objects`)
      expect(r.rows.map((x) => x.name)).toEqual([`${A}/chat/${lessonA}/1.jpg`])
      await db.exec(`delete from storage.objects where name = '${A}/chat/${lessonA}/1.jpg'`)
      expect((await db.query<any>(`select count(*)::int as n from storage.objects`)).rows[0].n).toBe(0)
    })
  })
  test('not in another user\'s prefix, not outside chat/ (lesson files stay service-role only), not in another bucket', async () => {
    await asUser(A, async () => {
      await rejects(obj(`${B}/chat/x/1.jpg`))
      await rejects(obj(`${A}/proj/lesson/abc.png`))
      await rejects(obj(`${A}/1.jpg`))
      await rejects(`insert into storage.objects (bucket_id, name) values ('other', '${A}/chat/x/1.jpg')`)
    })
  })
  test('a user can neither read nor delete another user\'s chat images', async () => {
    await db.exec(obj(`${A}/chat/${lessonA}/keep.jpg`))
    await asUser(B, async () => {
      expect((await db.query<any>(`select count(*)::int as n from storage.objects`)).rows[0].n).toBe(0)
      await db.exec(`delete from storage.objects where name = '${A}/chat/${lessonA}/keep.jpg'`)
    })
    expect((await db.query<any>(`select count(*)::int as n from storage.objects`)).rows[0].n).toBe(1)
  })
  test('anon has no access to anything new', async () => {
    await db.exec('set role anon')
    try {
      await rejects(`select * from edo.chat_messages`)
    } finally {
      await db.exec('reset role')
    }
  })
})
