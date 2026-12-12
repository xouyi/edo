import { readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { SQL } from 'bun'
import { CliError } from './errors.ts'
import { bundleDirs } from './paths.ts'
import { scrub } from './siteenv.ts'

const LOCAL = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])
const LOCK_KEY = 'edo:site:setup'

/** EDO_MIGRATIONS_DIR, else the migrations shipped in the package (<package>/migrations), or <repo>/supabase/migrations in a checkout. */
export async function findMigrationsDir(env: Record<string, string | undefined> = process.env): Promise<string> {
  const candidates = env.EDO_MIGRATIONS_DIR ? [resolve(env.EDO_MIGRATIONS_DIR)] : bundleDirs('migrations', join('supabase', 'migrations'))
  for (const dir of candidates) {
    const names = await readdir(dir).catch(() => null)
    if (names?.some((n) => n.endsWith('.sql'))) return dir
  }
  throw new CliError(`cannot find migrations (looked for *.sql in: ${candidates.join(', ')})`)
}

export async function listMigrations(dir: string): Promise<string[]> {
  return (await readdir(dir)).filter((n) => n.endsWith('.sql')).sort()
}

/** "host/database" for messages; never the password. */
export function describeTarget(url: string): string {
  try {
    const u = new URL(url)
    return `${u.hostname}/${decodeURIComponent(u.pathname.replace(/^\//, '')) || 'postgres'}`
  } catch {
    return '(invalid connection string)'
  }
}

export interface Connection {
  sql: SQL
  target: string
  close: () => Promise<void>
}

/** Opens ONE connection (so the session-level advisory lock and every transaction share it). TLS is required for non-local hosts. */
export async function connect(url: string): Promise<Connection> {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new CliError('the database connection string is not a valid URL (postgres://user:password@host:5432/db)', 2)
  }
  if (u.protocol !== 'postgres:' && u.protocol !== 'postgresql:') throw new CliError('the database connection string must start with postgres://', 2)
  const target = describeTarget(url)
  const local = LOCAL.has(u.hostname)
  const mode = u.searchParams.get('sslmode')
  if (!local && (mode === 'disable' || mode === 'allow' || mode === 'prefer')) {
    throw new CliError(`sslmode=${mode} is not accepted for ${u.hostname}: TLS is required for non-local databases`, 2)
  }
  const password = decodeURIComponent(u.password)
  const secrets = [url, password, u.password]
  const clean = new URL(url)
  clean.searchParams.delete('sslmode')
  const sql = new Bun.SQL(clean.toString(), { max: 1, connectionTimeout: 15, prepare: false, tls: local ? (mode === 'require' || mode === 'verify-full' ? true : false) : true })
  try {
    await sql`select 1`
  } catch (e) {
    await sql.close({ timeout: 0 }).catch(() => {})
    throw new CliError(`cannot connect to ${target}: ${scrub((e as Error).message, secrets)}`)
  }
  return { sql, target, close: () => sql.close({ timeout: 5 }) }
}

export interface PgFailure {
  message: string
  detail?: string
  hint?: string
  code?: string
}

export function pgFailure(e: unknown): PgFailure {
  const x = e as { message?: string; detail?: string; hint?: string; errno?: string }
  return { message: x.message ?? String(e), detail: x.detail || undefined, hint: x.hint || undefined, code: x.errno || undefined }
}

/** Applied migration names, or [] when the tracking table does not exist yet (touches nothing). */
export async function appliedMigrations(sql: SQL): Promise<string[]> {
  const rows = (await sql`select to_regclass('edo.schema_migrations')::text as t`) as { t: string | null }[]
  if (!rows[0]?.t) return []
  return ((await sql`select name from edo.schema_migrations order by name`) as { name: string }[]).map((r) => r.name)
}

export async function pendingMigrations(sql: SQL, dir: string): Promise<string[]> {
  const done = new Set(await appliedMigrations(sql))
  return (await listMigrations(dir)).filter((n) => !done.has(n))
}

export interface MigrateResult {
  applied: string[]
  alreadyApplied: number
  failed?: { file: string } & PgFailure
}

/** Applies pending files in name order, one transaction each (together with the bookkeeping insert), stopping at the first failure. */
export async function migrate(sql: SQL, dir: string): Promise<MigrateResult> {
  const locked = (await sql`select pg_try_advisory_lock(hashtext(${LOCK_KEY})) as ok`) as { ok: boolean }[]
  if (!locked[0]?.ok) throw new CliError('another "edo site setup" is running against this database; try again when it has finished')
  try {
    await sql.unsafe('create schema if not exists edo')
    await sql.unsafe('create table if not exists edo.schema_migrations (name text primary key, applied_at timestamptz not null default now())')
    const done = new Set(await appliedMigrations(sql))
    const files = await listMigrations(dir)
    const result: MigrateResult = { applied: [], alreadyApplied: files.filter((f) => done.has(f)).length }
    for (const file of files) {
      if (done.has(file)) continue
      const text = await readFile(join(dir, file), 'utf8')
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(text)
          await tx`insert into edo.schema_migrations (name) values (${file})`
        })
      } catch (e) {
        result.failed = { file, ...pgFailure(e) }
        return result
      }
      result.applied.push(file)
    }
    return result
  } finally {
    await sql`select pg_advisory_unlock(hashtext(${LOCK_KEY}))`.catch(() => {})
  }
}

export const DEFAULT_EXPOSED = 'public, graphql_public'
const quote = (s: string) => `'${s.replaceAll("'", "''")}'`

export interface ExposePlan {
  /** no `authenticator` role: not a Supabase database */
  supported: boolean
  /** a role-level override already exists (it, not the dashboard, decides) */
  hadOverride: boolean
  current: string[]
  next: string[]
  alreadyExposed: boolean
}

export async function planExpose(sql: SQL): Promise<ExposePlan> {
  const rows = (await sql`select rolconfig from pg_roles where rolname = 'authenticator'`) as { rolconfig: string[] | null }[]
  if (!rows.length) return { supported: false, hadOverride: false, current: [], next: [], alreadyExposed: false }
  const entry = rows[0]!.rolconfig?.find((c) => c.startsWith('pgrst.db_schemas='))
  const value = entry ? entry.slice('pgrst.db_schemas='.length) : DEFAULT_EXPOSED
  const current = value.split(',').map((s) => s.trim()).filter(Boolean)
  const alreadyExposed = current.includes('edo')
  return { supported: true, hadOverride: Boolean(entry), current, next: alreadyExposed ? current : [...current, 'edo'], alreadyExposed }
}

/** Writes the merged list to the authenticator role and tells PostgREST to reload. */
export async function applyExpose(sql: SQL, plan: ExposePlan): Promise<void> {
  await sql.unsafe(`alter role authenticator set pgrst.db_schemas = ${quote(plan.next.join(', '))}`)
  await sql.unsafe("notify pgrst, 'reload config'")
  await sql.unsafe("notify pgrst, 'reload schema'")
}

/** The service role (server only, bypasses RLS) needs to reach the schema. Anon gets nothing. Skipped when the role does not exist. */
export async function grantServiceRole(sql: SQL): Promise<boolean> {
  const roles = (await sql`select exists (select 1 from pg_roles where rolname = 'service_role') as has`) as { has: boolean }[]
  if (!roles[0]?.has) return false
  await sql.unsafe(`grant usage on schema edo to service_role;
grant all on all tables in schema edo to service_role;
grant all on all sequences in schema edo to service_role;
grant all on all routines in schema edo to service_role;
alter default privileges in schema edo grant all on tables to service_role;
alter default privileges in schema edo grant all on sequences to service_role;
alter default privileges in schema edo grant all on routines to service_role`)
  return true
}

export const DASHBOARD_STEPS = [
  'Supabase dashboard > your project > Project Settings > API (or Integrations > Data API > Settings)',
  'add "edo" to "Exposed schemas" and save',
]
