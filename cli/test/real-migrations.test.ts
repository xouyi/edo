import { expect, test } from 'bun:test'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { SUPABASE_STUB } from '../../site/tests/helpers/supabase-stub.ts'
import { edo } from './helpers.ts'

// The seam between the CLI's runner and the site's real migration files: neither side's own
// tests exercise the two together. The database is a stub of Supabase, not Supabase.
test('edo site setup applies the real migrations and exposes the edo schema', async () => {
  const db = await PGlite.create()
  await db.exec(`create role authenticator; ${SUPABASE_STUB}`)
  const port = 20000 + Math.floor(Math.random() * 30000)
  const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' })
  await server.start()
  const env = {
    EDO_DATABASE_URL: `postgres://postgres:x@127.0.0.1:${port}/postgres`,
    EDO_MIGRATIONS_DIR: resolve(import.meta.dir, '../../supabase/migrations'),
  }
  try {
    const first = await edo(process.cwd(), ['site', 'setup', '--json'], env)
    expect(first.err).toBe('')
    expect(first.code).toBe(0)
    expect(first.json.applied.length).toBeGreaterThanOrEqual(2)

    const tables = (await db.query<{ tablename: string }>("select tablename from pg_tables where schemaname = 'edo' order by 1")).rows.map((r) => r.tablename)
    expect(tables).toEqual(['api_keys', 'chat_messages', 'feedback', 'lesson_versions', 'lessons', 'progress', 'projects', 'quiz_cards', 'quiz_reviews', 'schema_migrations', 'user_ai_keys'])
    expect((await db.query("select 1 from pg_tables where schemaname = 'public'")).rows).toEqual([])
    expect((await db.query<{ public: boolean }>("select public from storage.buckets where id = 'edo-assets'")).rows).toEqual([{ public: false }])
    const conf = (await db.query<{ rolconfig: string[] }>("select rolconfig from pg_roles where rolname = 'authenticator'")).rows[0]?.rolconfig ?? []
    expect(conf.join(',')).toContain('edo')
    // The runner's blanket service_role grant must not reopen anything to anon.
    expect((await db.query("select 1 from information_schema.role_table_grants where table_schema = 'edo' and grantee = 'anon'")).rows).toEqual([])

    const again = await edo(process.cwd(), ['site', 'setup', '--json'], env)
    expect(again.code).toBe(0)
    expect(again.json.applied).toEqual([])
  } finally {
    await server.stop()
    await db.close()
  }
}, 60_000)
