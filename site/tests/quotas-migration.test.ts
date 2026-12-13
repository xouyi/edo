import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, migrationFiles } from './helpers/supabase-stub'

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
const H = (n: number) => String(n).padStart(64, '0')
let db: PGlite

const file = (sha: string, size: number) => JSON.stringify([{ path: `a${sha.slice(-3)}.png`, sha256: sha, size, contentType: 'image/png' }])
// edo_push_quota with limits [lessons, versions, bytes]; null = unlimited
function push(user: string, lesson: string, n: number, files: string, max: [number | null, number | null, number | null]) {
  return db.query<any>(
    `select * from edo.edo_push_quota($1,'p',$2,$3,'{"title":"t"}'::jsonb,'body',null,$4::jsonb,null,$5,$6,$7)`,
    [user, lesson, H(n), files, ...max],
  )
}
async function asUser(uid: string, fn: () => Promise<void>) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false)`)
  try { await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) }
}

beforeAll(async () => {
  db = await freshDb(Infinity)
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@x.test'), ('${B}', 'b@x.test')`)
  await db.exec(`insert into edo.projects (user_id, slug, title) values ('${A}', 'p', 'P'), ('${B}', 'p', 'P')`)
})
afterAll(async () => { await db.close() })

test('plain file: no transaction control, nothing for anon', () => {
  const f = migrationFiles().find((x) => x.name === '20261215000000_quotas.sql')!
  expect(f.sql.replace(/\$\$[\s\S]*?\$\$/g, '').replace(/--.*$/gm, '')).not.toMatch(/^\s*(begin|commit)\b/im)
  expect(f.sql).not.toMatch(/grant\b[^;]*\bto\b[^;]*\banon\b/i)
})

describe('edo_push_quota', () => {
  test('counts storage once per distinct file per lesson, plus text', async () => {
    await push(A, 'one', 1, file(H(900), 1000), [null, null, null])
    await push(A, 'one', 2, file(H(900), 1000), [null, null, null]) // same sha again: same object
    await push(A, 'two', 3, file(H(900), 1000), [null, null, null]) // other lesson: another object
    const u = (await db.query<any>(`select * from edo.edo_usage($1)`, [A])).rows[0]
    expect(u.projects).toBe(1)
    expect(u.lessons).toBe(2)
    expect(Number(u.storage_bytes)).toBe(2000 + 3 * 4) // two objects + three bodies of 4 bytes
    expect((await db.query<any>(`select * from edo.edo_usage($1)`, [B])).rows[0].lessons).toBe(0)
  })

  test('refuses a version over the limit and rolls everything back', async () => {
    await expect(push(A, 'one', 10, '[]', [null, 2, null])).rejects.toMatchObject({ message: 'quota_exceeded:versions' })
    expect((await db.query<any>(`select version from edo.lessons where slug = 'one' and user_id = $1`, [A])).rows[0].version).toBe(2)
    // an unchanged push is not a new version and always passes
    expect((await push(A, 'one', 2, file(H(900), 1000), [null, 2, null])).rows[0].out_created).toBe(false)
  })

  test('refuses a new lesson over the limit, and keeps no row of it', async () => {
    await expect(push(A, 'three', 11, '[]', [2, null, null])).rejects.toMatchObject({ message: 'quota_exceeded:lessons' })
    expect((await db.query<any>(`select count(*)::int n from edo.lessons where user_id = $1`, [A])).rows[0].n).toBe(2)
    await push(A, 'three', 11, '[]', [3, null, null])
  })

  test('refuses over the storage limit; a failed push leaves nothing', async () => {
    const before = Number((await db.query<any>(`select edo.edo_account_bytes($1) b`, [A])).rows[0].b)
    await expect(push(A, 'one', 12, file(H(901), 5000), [null, null, before + 100])).rejects.toMatchObject({ code: 'EDQ01', message: 'quota_exceeded:storage' })
    expect(Number((await db.query<any>(`select edo.edo_account_bytes($1) b`, [A])).rows[0].b)).toBe(before)
    await push(A, 'one', 12, file(H(901), 5000), [null, null, before + 5100])
  })

  test('parallel pushes of one account cannot both pass the last slot', async () => {
    const used = Number((await db.query<any>(`select edo.edo_account_bytes($1) b`, [B])).rows[0].b)
    const results = await Promise.allSettled(
      [20, 21, 22, 23].map((n) => push(B, `par${n}`, n, file(H(n), 1000), [null, null, used + 1000 + 8 + 4])),
    )
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(Number((await db.query<any>(`select edo.edo_account_bytes($1) b`, [B])).rows[0].b)).toBeLessThanOrEqual(used + 1012)
  })

  test('only the service role may call the functions', async () => {
    await asUser(A, async () => {
      await expect(db.query(`select * from edo.edo_usage($1)`, [B])).rejects.toThrow(/permission denied/)
      await expect(push(A, 'x', 99, '[]', [null, null, null])).rejects.toThrow(/permission denied/)
    })
  })
})

describe('length limits on browser-writable text', () => {
  test('feedback, chat and key rows over the limit are refused; normal ones pass', async () => {
    const lesson = (await db.query<any>(`select id from edo.lessons where user_id = $1 limit 1`, [A])).rows[0].id
    await asUser(A, async () => {
      await db.query(`insert into edo.feedback (user_id, lesson_id, version, kind, comment) values ($1,$2,1,'note',$3)`, [A, lesson, 'x'.repeat(2000)])
      await expect(db.query(`insert into edo.feedback (user_id, lesson_id, version, kind, comment) values ($1,$2,1,'note',$3)`, [A, lesson, 'x'.repeat(4001)])).rejects.toThrow(/feedback_comment_len/)
      await expect(db.query(`insert into edo.feedback (user_id, lesson_id, version, kind, quote) values ($1,$2,1,'note',$3)`, [A, lesson, 'x'.repeat(4001)])).rejects.toThrow(/feedback_quote_len/)
      await expect(db.query(`insert into edo.chat_messages (user_id, lesson_id, version, role, content) values ($1,$2,1,'user',$3)`, [A, lesson, 'x'.repeat(60001)])).rejects.toThrow(/chat_messages_content_len/)
      await expect(db.query(`insert into edo.chat_messages (user_id, lesson_id, version, role, content, activity) values ($1,$2,1,'user','a',$3::jsonb)`, [A, lesson, JSON.stringify(['x'.repeat(200001)])])).rejects.toThrow(/activity_size/)
      await expect(db.query(`insert into edo.api_keys (user_id, name, prefix, key_hash) values ($1,'k',$2,$3)`, [A, 'p'.repeat(33), 'a'.repeat(64)])).rejects.toThrow(/api_keys_prefix_len/)
      await expect(db.query(`insert into edo.quiz_cards (user_id, lesson_id, question_id) values ($1,$2,$3)`, [A, lesson, 'q'.repeat(201)])).rejects.toThrow(/question_id_len/)
    })
  })
})
