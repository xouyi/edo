import { beforeAll, describe, expect, test } from 'bun:test'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

// Minimal stand-in for what Supabase provides. NOT a real Supabase project.
const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable
  as $$ select string_to_array(name, '/') $$;
grant usage on schema auth, storage to anon, authenticated, service_role;
grant select on storage.objects, storage.buckets to authenticated;
grant all on storage.objects, storage.buckets to service_role;
grant usage on schema public to anon, authenticated, service_role;
`

const migration = readFileSync(new URL('../../supabase/migrations/20261206000000_init.sql', import.meta.url), 'utf8')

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
    'select * from public.edo_push_version($1,$2,$3,$4,$5::jsonb,$6,$7::jsonb,$8::jsonb,$9)',
    [user, 'proj', 'les', hash, JSON.stringify(fm), 'body', quiz && JSON.stringify(quiz), '[]', 'note'],
  )
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(SUPABASE_STUB)
  await db.exec(migration)
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@x.test'), ('${B}', 'b@x.test')`)
  await db.exec(`insert into public.projects (user_id, slug, title) values ('${A}', 'proj', 'P'), ('${B}', 'proj', 'P')`)
})

describe('edo_push_version', () => {
  test('first push creates lesson, version 1 and quiz cards', async () => {
    const r = await push(A, HASH1, ['q1', 'q2'])
    expect(r.rows[0]).toMatchObject({ out_created: true, out_version: 1 })
    const lesson = await db.query<any>(`select * from public.lessons where user_id = '${A}'`)
    expect(lesson.rows[0]).toMatchObject({ version: 1, title: 'Raft', minutes: 7, kind: 'research', sort_order: 2, level: 'beginner' })
    expect(lesson.rows[0].tags).toEqual(['a', 'b'])
    expect(lesson.rows[0].current_version_id).toBeTruthy()
    const cards = await db.query<any>(`select question_id, active, ease from public.quiz_cards order by question_id`)
    expect(cards.rows).toEqual([
      { question_id: 'q1', active: true, ease: 2.5 },
      { question_id: 'q2', active: true, ease: 2.5 },
    ])
  })

  test('same hash is a no-op', async () => {
    const r = await push(A, HASH1, ['q1', 'q2'])
    expect(r.rows[0]).toMatchObject({ out_created: false, out_version: 1 })
    const n = await db.query<any>(`select count(*)::int as n from public.lesson_versions`)
    expect(n.rows[0].n).toBe(1)
  })

  test('new version syncs quiz cards and keeps scheduling state', async () => {
    await db.exec(`update public.quiz_cards set reps = 3, interval_days = 6 where question_id = 'q1'`)
    await db.exec(`insert into public.progress (user_id, lesson_id, status, last_version_read)
      select user_id, id, 'done', 1 from public.lessons`)
    const r = await push(A, HASH2, ['q1', 'q3'], { title: 'Raft v2' })
    expect(r.rows[0]).toMatchObject({ out_created: true, out_version: 2 })
    const cards = await db.query<any>(`select question_id, active, reps from public.quiz_cards order by question_id`)
    expect(cards.rows).toEqual([
      { question_id: 'q1', active: true, reps: 3 },
      { question_id: 'q2', active: false, reps: 0 },
      { question_id: 'q3', active: true, reps: 0 },
    ])
    const l = await db.query<any>(`select l.version, l.title, p.status, p.last_version_read from public.lessons l join public.progress p on p.lesson_id = l.id`)
    expect(l.rows[0]).toEqual({ version: 2, title: 'Raft v2', status: 'done', last_version_read: 1 })
  })

  test('a removed question comes back when re-added', async () => {
    await push(A, 'c'.repeat(64), ['q2'])
    const cards = await db.query<any>(`select question_id, active from public.quiz_cards order by question_id`)
    expect(cards.rows.map((c) => c.active)).toEqual([false, true, false])
  })

  test('push without a quiz deactivates all cards', async () => {
    await push(A, 'd'.repeat(64), null)
    const cards = await db.query<any>(`select count(*)::int as n from public.quiz_cards where active`)
    expect(cards.rows[0].n).toBe(0)
  })

  test('unknown project raises', async () => {
    await expect(
      db.query(`select * from public.edo_push_version($1,'nope','x',$2,'{"title":"t"}'::jsonb,'b',null,'[]'::jsonb,null)`, [A, HASH1]),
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
    await db.exec(`insert into public.feedback (user_id, lesson_id, version, kind, quote)
      select user_id, id, 1, 'confused', 'q' from public.lessons`)
    await asUser(B, async () => {
      for (const t of ['projects', 'lessons', 'lesson_versions', 'feedback', 'quiz_cards']) {
        const r = await db.query<any>(`select count(*)::int as n from public.${t}`)
        expect(r.rows[0].n).toBe(t === 'projects' ? 1 : 0)
      }
    })
    await asUser(A, async () => {
      const r = await db.query<any>(`select count(*)::int as n from public.feedback`)
      expect(r.rows[0].n).toBe(1)
    })
  })

  test('anonymous sees nothing and cannot write', async () => {
    await asUser(null, async () => {
      const r = await db.query<any>(`select count(*)::int as n from public.lessons`)
      expect(r.rows[0].n).toBe(0)
      await expect(db.exec(`insert into public.progress (user_id, lesson_id) values ('${A}', gen_random_uuid())`)).rejects.toThrow(/row-level security/)
    })
  })

  test('a user cannot write rows for someone else or edit lesson content', async () => {
    const lesson = (await db.query<any>(`select id from public.lessons limit 1`)).rows[0].id
    await asUser(B, async () => {
      await expect(
        db.exec(`insert into public.feedback (user_id, lesson_id, version, kind) values ('${A}', '${lesson}', 1, 'note')`),
      ).rejects.toThrow(/row-level security/)
      await expect(db.exec(`update public.lessons set title = 'x'`)).rejects.toThrow(/permission denied/)
    })
    await asUser(A, async () => {
      await expect(db.exec(`update public.lesson_versions set body = 'x'`)).rejects.toThrow(/permission denied/)
      await expect(db.exec(`delete from public.lessons`)).rejects.toThrow(/permission denied/)
    })
  })

  test('api keys are per user and the hash is unique', async () => {
    await db.exec(`insert into public.api_keys (user_id, name, prefix, key_hash) values ('${A}', 'k', 'edo_abcd', '${HASH1}')`)
    await expect(
      db.exec(`insert into public.api_keys (user_id, name, prefix, key_hash) values ('${B}', 'k', 'edo_abcd', '${HASH1}')`),
    ).rejects.toThrow()
    await asUser(B, async () => {
      const r = await db.query<any>(`select count(*)::int as n from public.api_keys`)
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
