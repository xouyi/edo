import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'

// Minimal stand-in for what Supabase provides. NOT a real Supabase project.
export const SUPABASE_STUB = `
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
-- Supabase grants authenticated full table access on storage.objects; row-level security restricts it.
grant all on storage.objects to authenticated;
grant select on storage.buckets to authenticated;
grant all on storage.objects, storage.buckets to service_role;
`


/** What `edo site setup` leaves before it runs any migration file. */
export const CLI_STATE = `
create schema if not exists edo;
create table if not exists edo.schema_migrations (name text primary key, applied_at timestamptz not null default now());
`

export const MIGRATIONS_DIR = new URL('../../../supabase/migrations/', import.meta.url)

export function migrationFiles(): { name: string; sql: string }[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(new URL(name, MIGRATIONS_DIR), 'utf8') }))
}

/** Same as the CLI: each file in name order, each in its own transaction, then recorded. `upTo` limits how many run. */
export async function applyMigrations(db: PGlite, upTo = Infinity) {
  const done = new Set((await db.query<{ name: string }>('select name from edo.schema_migrations')).rows.map((r) => r.name))
  for (const f of migrationFiles().slice(0, upTo)) {
    if (done.has(f.name)) continue
    await db.transaction(async (tx) => {
      await tx.exec(f.sql)
      await tx.query('insert into edo.schema_migrations (name) values ($1)', [f.name])
    })
  }
}

/** Empty Supabase-like database in the state the CLI leaves it, optionally with migrations applied. */
export async function freshDb(upTo = 0): Promise<PGlite> {
  const db = new PGlite()
  await db.exec(SUPABASE_STUB)
  await db.exec(CLI_STATE)
  await applyMigrations(db, upTo)
  return db
}
