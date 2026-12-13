import { beforeAll, describe, expect, test } from 'bun:test'
import type { PGlite } from '@electric-sql/pglite'
import { applyMigrations, freshDb, migrationFiles } from './helpers/supabase-stub'

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
const HASH1 = 'a'.repeat(64)
const HASH2 = 'b'.repeat(64)

let db: PGlite

async function asUser(uid: string | null, fn: () => Promise<void>) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`)
  try {
    await fn()
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`)
  }
}

function push(user: string, hash: string, quizIds: string[] | null, extra: { order?: number; title?: string } = {}) {
  const fm = { title: extra.title ?? 'Raft', summary: 's', tags: ['a', 'b'], level: 'beginner', minutes: 7, kind: 'research', order: extra.order ?? 2 }
  const quiz = quizIds ? { questions: quizIds.map((id) => ({ id, type: 'open', prompt: 'p', answer: 'a' })) } : null
  return db.query<{ out_created: boolean; out_version: number; out_lesson_id: string }>(
    'select * from edo.edo_push_version($1,$2,$3,$4,$5::jsonb,$6,$7::jsonb,$8::jsonb,$9)',
    [user, 'proj', 'les', hash, JSON.stringify(fm), 'body', quiz && JSON.stringify(quiz), '[]', 'note'],
  )
}

beforeAll(async () => {
  db = await freshDb(Infinity)
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@x.test'), ('${B}', 'b@x.test')`)
  await db.exec(`insert into edo.projects (user_id, slug, title) values ('${A}', 'proj', 'P'), ('${B}', 'proj', 'P')`)
})

describe('edo_push_version', () => {
  test('first push creates lesson, version 1 and quiz cards', async () => {
    const r = await push(A, HASH1, ['q1', 'q2'])
    expect(r.rows[0]).toMatchObject({ out_created: true, out_version: 1 })
    const lesson = await db.query<any>(`select * from edo.lessons where user_id = '${A}'`)
    expect(lesson.rows[0]).toMatchObject({ version: 1, title: 'Raft', minutes: 7, kind: 'research', sort_order: 2, level: 'beginner' })
    expect(lesson.rows[0].tags).toEqual(['a', 'b'])
    expect(lesson.rows[0].current_version_id).toBeTruthy()
    const cards = await db.query<any>(`select question_id, active, ease from edo.quiz_cards order by question_id`)
    expect(cards.rows).toEqual([
      { question_id: 'q1', active: true, ease: 2.5 },
      { question_id: 'q2', active: true, ease: 2.5 },
    ])
  })

  test('same hash is a no-op', async () => {
    const r = await push(A, HASH1, ['q1', 'q2'])
    expect(r.rows[0]).toMatchObject({ out_created: false, out_version: 1 })
    const n = await db.query<any>(`select count(*)::int as n from edo.lesson_versions`)
    expect(n.rows[0].n).toBe(1)
  })

  test('new version syncs quiz cards and keeps scheduling state', async () => {
    await db.exec(`update edo.quiz_cards set reps = 3, interval_days = 6 where question_id = 'q1'`)
    await db.exec(`insert into edo.progress (user_id, lesson_id, status, last_version_read)
      select user_id, id, 'done', 1 from edo.lessons`)
    const r = await push(A, HASH2, ['q1', 'q3'], { title: 'Raft v2' })
    expect(r.rows[0]).toMatchObject({ out_created: true, out_version: 2 })
    const cards = await db.query<any>(`select question_id, active, reps from edo.quiz_cards order by question_id`)
    expect(cards.rows).toEqual([
      { question_id: 'q1', active: true, reps: 3 },
      { question_id: 'q2', active: false, reps: 0 },
      { question_id: 'q3', active: true, reps: 0 },
    ])
    const l = await db.query<any>(`select l.version, l.title, p.status, p.last_version_read from edo.lessons l join edo.progress p on p.lesson_id = l.id`)
    expect(l.rows[0]).toEqual({ version: 2, title: 'Raft v2', status: 'done', last_version_read: 1 })
  })

  test('a removed question comes back when re-added', async () => {
    await push(A, 'c'.repeat(64), ['q2'])
    const cards = await db.query<any>(`select question_id, active from edo.quiz_cards order by question_id`)
    expect(cards.rows.map((c) => c.active)).toEqual([false, true, false])
  })

  test('push without a quiz deactivates all cards', async () => {
    await push(A, 'd'.repeat(64), null)
    const cards = await db.query<any>(`select count(*)::int as n from edo.quiz_cards where active`)
    expect(cards.rows[0].n).toBe(0)
  })

  test('unknown project raises', async () => {
    await expect(
      db.query(`select * from edo.edo_push_version($1,'nope','x',$2,'{"title":"t"}'::jsonb,'b',null,'[]'::jsonb,null)`, [A, HASH1]),
    ).rejects.toThrow(/project_not_found/)
  })

  test('is not callable by authenticated users', async () => {
    await asUser(A, async () => {
      await expect(push(A, 'e'.repeat(64), null)).rejects.toThrow(/permission denied/)
    })
  })
})

describe('row-level security', () => {
  test('a user sees only own rows', async () => {
    await db.exec(`insert into edo.feedback (user_id, lesson_id, version, kind, quote)
      select user_id, id, 1, 'confused', 'q' from edo.lessons`)
    await asUser(B, async () => {
      for (const t of ['projects', 'lessons', 'lesson_versions', 'feedback', 'quiz_cards']) {
        const r = await db.query<any>(`select count(*)::int as n from edo.${t}`)
        expect(r.rows[0].n).toBe(t === 'projects' ? 1 : 0)
      }
    })
    await asUser(A, async () => {
      const r = await db.query<any>(`select count(*)::int as n from edo.feedback`)
      expect(r.rows[0].n).toBe(1)
    })
  })

  test('anonymous sees nothing and cannot write', async () => {
    await asUser(null, async () => {
      const r = await db.query<any>(`select count(*)::int as n from edo.lessons`)
      expect(r.rows[0].n).toBe(0)
      await expect(db.exec(`insert into edo.progress (user_id, lesson_id) values ('${A}', gen_random_uuid())`)).rejects.toThrow(/row-level security/)
    })
  })

  test('a user cannot write rows for someone else or edit lesson content', async () => {
    const lesson = (await db.query<any>(`select id from edo.lessons limit 1`)).rows[0].id
    await asUser(B, async () => {
      await expect(
        db.exec(`insert into edo.feedback (user_id, lesson_id, version, kind) values ('${A}', '${lesson}', 1, 'note')`),
      ).rejects.toThrow(/row-level security/)
      await expect(db.exec(`update edo.lessons set title = 'x'`)).rejects.toThrow(/permission denied/)
    })
    await asUser(A, async () => {
      await expect(db.exec(`update edo.lesson_versions set body = 'x'`)).rejects.toThrow(/permission denied/)
      await expect(db.exec(`delete from edo.lessons`)).rejects.toThrow(/permission denied/)
    })
  })

  test('api keys are per user and the hash is unique', async () => {
    await db.exec(`insert into edo.api_keys (user_id, name, prefix, key_hash) values ('${A}', 'k', 'edo_abcd', '${HASH1}')`)
    await expect(
      db.exec(`insert into edo.api_keys (user_id, name, prefix, key_hash) values ('${B}', 'k', 'edo_abcd', '${HASH1}')`),
    ).rejects.toThrow()
    await asUser(B, async () => {
      const r = await db.query<any>(`select count(*)::int as n from edo.api_keys`)
      expect(r.rows[0].n).toBe(0)
    })
  })

  test('storage: only the owner reads own prefix; bucket is private', async () => {
    const bucket = await db.query<any>(`select public from storage.buckets where id = 'edo-assets'`)
    expect(bucket.rows[0].public).toBe(false)
    await db.exec(`insert into storage.objects (bucket_id, name) values
      ('edo-assets', '${A}/proj/les/${HASH1}.png'), ('edo-assets', '${B}/proj/les/${HASH2}.png')`)
    await asUser(A, async () => {
      const r = await db.query<any>(`select name from storage.objects`)
      expect(r.rows.map((o) => o.name)).toEqual([`${A}/proj/les/${HASH1}.png`])
    })
    await asUser(null, async () => {
      const r = await db.query<any>(`select count(*)::int as n from storage.objects`).catch(() => ({ rows: [{ n: 0 }] }))
      expect(r.rows[0].n).toBe(0)
    })
  })
})

const EDO_TABLES = ['api_keys', 'projects', 'lessons', 'lesson_versions', 'progress', 'feedback', 'quiz_cards', 'quiz_reviews', 'chat_messages', 'user_ai_keys']

describe('schema edo: privileges', () => {
  test('all files apply in order, in transactions, on the empty state the CLI leaves', async () => {
    const empty = await freshDb(0)
    expect((await empty.query<any>(`select count(*)::int as n from pg_tables where schemaname = 'public'`)).rows[0].n).toBe(0)
    await applyMigrations(empty)
    const done = await empty.query<any>('select name from edo.schema_migrations order by name')
    expect(done.rows.map((r) => r.name)).toEqual(migrationFiles().map((f) => f.name))
    expect(migrationFiles()).toHaveLength(6)
    // nothing landed outside edo (storage bucket and policy aside)
    const strays = await empty.query<any>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r','v','S','m')`)
    expect(strays.rows).toEqual([])
    const fns = await empty.query<any>(
      `select p.proname, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'edo'`)
    expect(fns.rows.map((f) => f.proname).sort()).toEqual(['edo_account_bytes', 'edo_push_quota', 'edo_push_version', 'edo_schedule_cards_on_done', 'edo_usage'])
    for (const f of fns.rows) expect(f.proconfig).toContain('search_path=edo, pg_temp')
  })

  test('a failing file rolls back completely', async () => {
    const empty = await freshDb(0)
    await expect(empty.transaction(async (tx) => { await tx.exec(migrationFiles()[0]!.sql); await tx.exec('select 1/0') })).rejects.toThrow()
    expect((await empty.query<any>(`select count(*)::int as n from pg_tables where schemaname = 'edo'`)).rows[0].n).toBe(1)
  })

  test('files contain no transaction control', () => {
    for (const f of migrationFiles()) {
      const top = f.sql.replace(/\$\$[\s\S]*?\$\$/g, '').replace(/--.*$/gm, '')
      expect(/^\s*(begin|commit|rollback|start transaction)\b/im.test(top)).toBe(false)
    }
  })

  test('every table has row-level security enabled', async () => {
    const r = await db.query<any>(`select tablename, rowsecurity from pg_tables where schemaname = 'edo' and tablename <> 'schema_migrations' order by tablename`)
    expect(r.rows.map((t) => t.tablename).sort()).toEqual([...EDO_TABLES].sort())
    for (const t of r.rows) expect(t.rowsecurity).toBe(true)
  })

  test('anon cannot touch any edo table, function or the schema', async () => {
    await db.exec(`set role anon`)
    try {
      for (const t of EDO_TABLES) await expect(db.query(`select * from edo.${t}`)).rejects.toThrow(/permission denied/)
      await expect(db.query(`select * from edo.lessons`)).rejects.toThrow(/permission denied/)
      await expect(push(A, 'f'.repeat(64), null)).rejects.toThrow(/permission denied/)
    } finally {
      await db.exec('reset role')
    }
    const g = await db.query<any>(
      `select has_schema_privilege('anon', 'edo', 'usage') as u, has_schema_privilege('authenticated', 'edo', 'usage') as a,
              has_schema_privilege('service_role', 'edo', 'usage') as s`)
    expect(g.rows[0]).toEqual({ u: false, a: true, s: true })
  })

  test('authenticated sees only its own rows in every table', async () => {
    const lesson = (await db.query<any>(`select id from edo.lessons where user_id = '${A}' limit 1`)).rows[0].id
    await db.exec(`insert into edo.progress (user_id, lesson_id) values ('${A}', '${lesson}') on conflict do nothing`)
    await db.exec(`insert into edo.chat_messages (user_id, lesson_id, version, role, content) values ('${A}', '${lesson}', 1, 'user', 'hi')`)
    await asUser(B, async () => {
      for (const t of EDO_TABLES) {
        const r = await db.query<any>(`select count(*)::int as n from edo.${t} where user_id <> '${B}'`)
        expect(r.rows[0].n).toBe(0)
      }
    })
    await asUser(A, async () => {
      for (const t of ['projects', 'lessons', 'lesson_versions', 'progress', 'chat_messages']) {
        const r = await db.query<any>(`select count(*)::int as n, count(*) filter (where user_id = '${A}')::int as mine from edo.${t}`)
        expect(r.rows[0].n).toBeGreaterThan(0)
        expect(r.rows[0].n).toBe(r.rows[0].mine)
      }
    })
  })

  test('authenticated cannot insert into the push-only tables or run edo_push_version', async () => {
    await asUser(A, async () => {
      await expect(db.exec(`insert into edo.projects (user_id, slug, title) values ('${A}', 'mine', 'x')`)).rejects.toThrow(/permission denied/)
      await expect(
        db.exec(`insert into edo.lessons (user_id, project_id, slug, title) select '${A}', id, 'x', 'x' from edo.projects`),
      ).rejects.toThrow(/permission denied/)
      await expect(
        db.exec(`insert into edo.lesson_versions (user_id, lesson_id, version, content_hash, frontmatter, body)
          select '${A}', id, 99, '${HASH1}', '{}', 'b' from edo.lessons`),
      ).rejects.toThrow(/permission denied/)
      await expect(push(A, 'f'.repeat(64), null)).rejects.toThrow(/permission denied/)
    })
  })

  test('exact table privileges per role', async () => {
    const q = async (role: string) =>
      Object.fromEntries(
        (await db.query<any>(
          `select table_name, string_agg(privilege_type, ',' order by privilege_type) as p
           from information_schema.role_table_grants where grantee = $1 and table_schema = 'edo' group by table_name order by table_name`, [role])).rows.map((r) => [r.table_name, r.p]),
      )
    expect(await q('anon')).toEqual({})
    expect(await q('authenticated')).toEqual({
      api_keys: 'INSERT,SELECT,UPDATE',
      chat_messages: 'DELETE,INSERT,SELECT,UPDATE',
      feedback: 'DELETE,INSERT,SELECT,UPDATE',
      lesson_versions: 'SELECT',
      lessons: 'SELECT',
      progress: 'DELETE,INSERT,SELECT,UPDATE',
      projects: 'SELECT',
      quiz_cards: 'DELETE,INSERT,SELECT,UPDATE',
      quiz_reviews: 'DELETE,INSERT,SELECT,UPDATE',
    })
    const svc = await q('service_role')
    expect(Object.keys(svc).sort()).toEqual([...EDO_TABLES, 'schema_migrations'].sort())
  })

  test('service_role may execute edo_push_version; later tables are granted by default', async () => {
    const e = await db.query<any>(`select has_function_privilege('service_role', 'edo.edo_push_version(uuid,text,text,text,jsonb,text,jsonb,jsonb,text)', 'execute') as s,
      has_function_privilege('authenticated', 'edo.edo_push_version(uuid,text,text,text,jsonb,text,jsonb,jsonb,text)', 'execute') as a,
      has_function_privilege('anon', 'edo.edo_push_version(uuid,text,text,text,jsonb,text,jsonb,jsonb,text)', 'execute') as n`)
    expect(e.rows[0]).toEqual({ s: true, a: false, n: false })
    await db.exec(`create table edo.later (id int)`)
    const l = await db.query<any>(`select has_table_privilege('service_role', 'edo.later', 'insert') as s, has_table_privilege('authenticated', 'edo.later', 'select') as a, has_table_privilege('anon', 'edo.later', 'select') as n`)
    expect(l.rows[0]).toEqual({ s: true, a: false, n: false })
    await db.exec(`drop table edo.later`)
  })

  test('search_path hijack: a shadowing table in pg_temp or public is ignored', async () => {
    await db.exec(`create table public.lessons (id uuid, user_id uuid, project_id uuid, slug text, title text)`)
    const r = await push(A, '9'.repeat(64), ['q1'])
    expect(r.rows[0]!.out_created).toBe(true)
    await db.exec(`drop table public.lessons`)
  })
})
