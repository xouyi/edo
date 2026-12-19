import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { edo, tmp } from './helpers.ts'

const INDEX = resolve(import.meta.dir, '../src/index.ts')
const GOOD = resolve(import.meta.dir, 'fixtures/migrations')
const BAD = resolve(import.meta.dir, 'fixtures/migrations-bad')

// ------------------------------------------------------------ setup (real Postgres wire protocol via PGlite)

const PASSWORD = 'db-pass-w0rd'
let db: PGlite
let server: PGLiteSocketServer
let url: string
let port = 0

const setup = (dir: string, extra: string[] = []) => edo(process.cwd(), ['site', 'setup', '--json', ...extra], { EDO_DATABASE_URL: url, EDO_MIGRATIONS_DIR: dir })
const recorded = async () => ((await db.query<{ name: string }>('select name from edo.schema_migrations order by name')).rows.map((r) => r.name))
const exposed = async () => (await db.query<{ rolconfig: string[] | null }>("select rolconfig from pg_roles where rolname = 'authenticator'")).rows[0]?.rolconfig ?? null

describe('site setup', () => {
beforeEach(async () => {
  db = await PGlite.create()
  await db.exec('create role authenticator; create role service_role; create role anon')
  port = 20000 + Math.floor(Math.random() * 30000)
  server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' })
  await server.start()
  url = `postgres://postgres:${PASSWORD}@127.0.0.1:${port}/postgres`
})
afterEach(async () => {
  await server.stop()
  await db.close()
})

  test('applies files in order, records them, and a re-run is a no-op', async () => {
    const r = await setup(GOOD)
    expect(r.code).toBe(0)
    expect(r.json.applied).toEqual(['20260101000000_one.sql', '20260101010000_two.sql'])
    expect(await recorded()).toEqual(r.json.applied)
    expect((await db.query('select note, extra from edo.alpha')).rows).toEqual([{ note: 'semi;colon', extra: null }])
    expect(r.out + r.err).not.toContain(PASSWORD)

    const again = await edo(process.cwd(), ['site', 'setup'], { EDO_DATABASE_URL: url, EDO_MIGRATIONS_DIR: GOOD })
    expect(again.code).toBe(0)
    expect(again.out).toContain('nothing to apply')
    expect(again.out).toContain('Next steps')
    expect(again.out).toContain('edo site user add')
    expect(again.out).toContain('edo site check')
    expect(again.out + again.err).not.toContain(PASSWORD)
    expect((await recorded()).length).toBe(2)
  })

  test('a failing file rolls back fully and stops; earlier files stay applied', async () => {
    const r = await setup(BAD)
    expect(r.code).toBe(1)
    expect(r.json.ok).toBe(false)
    expect(r.json.applied).toEqual(['20260101000000_one.sql'])
    expect(r.json.failed.file).toBe('20260101010000_two.sql')
    expect(r.json.failed.message).toContain('no_such_function')
    expect(await recorded()).toEqual(['20260101000000_one.sql'])
    const tables = (await db.query<{ t: string }>("select tablename as t from pg_tables where schemaname = 'edo' order by 1")).rows.map((x) => x.t)
    expect(tables).toEqual(['good', 'schema_migrations']) // "half" rolled back, "never" not reached
    const human = await edo(process.cwd(), ['site', 'setup'], { EDO_DATABASE_URL: url, EDO_MIGRATIONS_DIR: BAD })
    expect(human.code).toBe(1)
    expect(human.out).toContain('FAILED 20260101010000_two.sql')
  })

  test('--dry-run lists pending files and changes nothing', async () => {
    const r = await setup(GOOD, ['--dry-run'])
    expect(r.code).toBe(0)
    expect(r.json.pending).toEqual(['20260101000000_one.sql', '20260101010000_two.sql'])
    expect((await db.query("select 1 from pg_namespace where nspname = 'edo'")).rows).toHaveLength(0)
    expect(await exposed()).toBeNull()
  })

  test('the exposed-schemas value is merged, not replaced', async () => {
    const r = await setup(GOOD)
    expect(r.json.expose.status).toBe('done')
    expect(await exposed()).toEqual(['pgrst.db_schemas=public, graphql_public, edo'])

    await db.exec("alter role authenticator set pgrst.db_schemas = 'public, extensions, other'")
    const again = await setup(GOOD)
    expect(again.code).toBe(0)
    expect(await exposed()).toEqual(['pgrst.db_schemas=public, extensions, other, edo'])

    const third = await setup(GOOD)
    expect(third.json.expose.status).toBe('already')
    expect(await exposed()).toEqual(['pgrst.db_schemas=public, extensions, other, edo'])
  })

  test('service_role gets the schema, anon gets nothing', async () => {
    await setup(GOOD)
    const q = async (role: string) => (await db.query<{ ok: boolean }>(`select has_table_privilege('${role}', 'edo.alpha', 'select') as ok`)).rows[0]!.ok
    expect(await q('service_role')).toBe(true)
    expect(await q('anon')).toBe(false)
  })

  test('--skip-expose and a database without the authenticator role print the dashboard steps', async () => {
    const r = await setup(GOOD, ['--skip-expose'])
    expect(r.json.expose.status).toBe('manual')
    expect(await exposed()).toBeNull()
    const human = await edo(process.cwd(), ['site', 'setup', '--skip-expose'], { EDO_DATABASE_URL: url, EDO_MIGRATIONS_DIR: GOOD })
    expect(human.out).toContain('Exposed schemas')
  })

  test('without a connection string and without a terminal it is a usage error; a bad URL never leaks the password', async () => {
    const r = await edo(process.cwd(), ['site', 'setup'], { EDO_MIGRATIONS_DIR: GOOD })
    expect(r.code).toBe(2)
    const bad = await edo(process.cwd(), ['site', 'setup'], { EDO_DATABASE_URL: `postgres://u:${PASSWORD}@127.0.0.1:1/nope`, EDO_MIGRATIONS_DIR: GOOD })
    expect(bad.code).toBe(1)
    expect(bad.err).toContain('127.0.0.1/nope')
    expect(bad.err + bad.out).not.toContain(PASSWORD)
    const plain = await edo(process.cwd(), ['site', 'setup'], { EDO_DATABASE_URL: `postgres://u:${PASSWORD}@db.example.com/x?sslmode=disable`, EDO_MIGRATIONS_DIR: GOOD })
    expect(plain.code).toBe(2)
    expect(plain.err).toContain('TLS is required')
    expect(plain.err).not.toContain(PASSWORD)
  })

  test('--env-file supplies the connection string; the environment wins over the file', async () => {
    const dir = await tmp()
    const file = join(dir, 'x.env')
    await writeFile(file, `# comment\nexport EDO_DATABASE_URL="${url}" # trailing\n`)
    const r = await edo(dir, ['site', 'setup', '--env-file', file, '--dry-run', '--json'], { EDO_MIGRATIONS_DIR: GOOD })
    expect(r.code).toBe(0)
    expect(r.json.pending).toHaveLength(2)
    const wrong = await edo(dir, ['site', 'setup', '--env-file', file, '--dry-run'], { EDO_MIGRATIONS_DIR: GOOD, EDO_DATABASE_URL: 'postgres://u:p@127.0.0.1:1/other' })
    expect(wrong.code).toBe(1)
    expect(wrong.err).toContain('127.0.0.1/other')
  })
})

// ------------------------------------------------------------ user add (needs a pseudo terminal)

const SERVICE_KEY = 'sb_secret_TESTONLYservicekey0123456789'
const USER_PASSWORD = 'correct horse battery'

interface Hit {
  method: string
  path: string
  headers: Record<string, string>
  body: any
}

function fakeAuth(mode: 'create' | 'exists' | 'deny') {
  const hits: Hit[] = []
  const srv = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(req) {
      const headers = Object.fromEntries(req.headers)
      hits.push({ method: req.method, path: new URL(req.url).pathname, headers, body: await req.json().catch(() => null) })
      if (mode === 'deny') return Response.json({ msg: 'invalid key' }, { status: 401 })
      if (mode === 'exists') return Response.json({ code: 422, error_code: 'email_exists', msg: 'A user with this email address has already been registered' }, { status: 422 })
      return Response.json({ id: 'u1', email: 'x' })
    },
  })
  return { hits, url: `http://127.0.0.1:${srv.port}`, stop: () => srv.stop(true) }
}

/** Runs the CLI under `script` (a pseudo terminal) and types the given lines when each prompt appears. */
async function onTty(args: string[], env: Record<string, string>, answers: string[]) {
  const proc = Bun.spawn(['script', '-qec', ['bun', INDEX, ...args].map((a) => `'${a}'`).join(' '), '/dev/null'], {
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
    env: { PATH: process.env.PATH ?? '', HOME: await tmp(), ...env },
  })
  let out = ''
  const reader = proc.stdout.getReader()
  const dec = new TextDecoder()
  let next = 0
  let seenPrompts = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    out += dec.decode(value)
    const prompts = (out.match(/\(hidden|Repeat the password/g) ?? []).length
    while (seenPrompts < prompts && next < answers.length) {
      seenPrompts++
      proc.stdin.write(answers[next++] + '\r')
      proc.stdin.flush()
    }
  }
  const code = await proc.exited
  return { code, out: out + (await new Response(proc.stderr).text()) }
}

const hasScript = Boolean(Bun.which('script'))

describe('site user add', () => {
  test('without a terminal it refuses with exit 2 and sends nothing', async () => {
    const auth = fakeAuth('create')
    const r = await edo(process.cwd(), ['site', 'user', 'add', 'me@example.com'], { SUPABASE_URL: auth.url, SUPABASE_SERVICE_KEY: SERVICE_KEY })
    auth.stop()
    expect(r.code).toBe(2)
    expect(r.err).toContain('interactively')
    expect(auth.hits).toHaveLength(0)
    expect((await edo(process.cwd(), ['site', 'user', 'add', 'not-an-email'])).code).toBe(2)
    expect((await edo(process.cwd(), ['site', 'user', 'add'])).code).toBe(2)
    expect((await edo(process.cwd(), ['site', 'user'])).code).toBe(2)
  })

  test.skipIf(!hasScript)('creates a confirmed user, sends the sb_secret key only in apikey, prints the reminder, leaks nothing', async () => {
    const auth = fakeAuth('create')
    const r = await onTty(['site', 'user', 'add', 'Me@Example.com'], { SUPABASE_URL: auth.url, SUPABASE_SERVICE_KEY: SERVICE_KEY }, [USER_PASSWORD, USER_PASSWORD])
    auth.stop()
    expect(r.code).toBe(0)
    expect(auth.hits).toHaveLength(1)
    const hit = auth.hits[0]!
    expect(hit.method).toBe('POST')
    expect(hit.path).toBe('/auth/v1/admin/users')
    expect(hit.headers.apikey).toBe(SERVICE_KEY)
    expect(hit.headers.authorization).toBeUndefined()
    expect(hit.body).toEqual({ email: 'me@example.com', password: USER_PASSWORD, email_confirm: true })
    expect(r.out).toContain('EDO_ALLOWED_EMAILS')
    expect(r.out).toContain('site/.env')
    expect(r.out).not.toContain(SERVICE_KEY)
    expect(r.out).not.toContain(USER_PASSWORD)
  })

  test.skipIf(!hasScript)('legacy JWT service keys also go in Authorization', async () => {
    const auth = fakeAuth('create')
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.c2ln'
    const r = await onTty(['site', 'user', 'add', 'me@example.com'], { SUPABASE_URL: auth.url, SUPABASE_SERVICE_KEY: jwt }, [USER_PASSWORD, USER_PASSWORD])
    auth.stop()
    expect(r.code).toBe(0)
    expect(auth.hits[0]!.headers.authorization).toBe(`Bearer ${jwt}`)
    expect(r.out).not.toContain(jwt)
  })

  test.skipIf(!hasScript)('an existing user is reported and exits 0', async () => {
    const auth = fakeAuth('exists')
    const r = await onTty(['site', 'user', 'add', 'me@example.com'], { SUPABASE_URL: auth.url, SUPABASE_SERVICE_KEY: SERVICE_KEY }, [USER_PASSWORD, USER_PASSWORD])
    auth.stop()
    expect(r.code).toBe(0)
    expect(r.out).toContain('already exists')
    expect(r.out).toContain('EDO_ALLOWED_EMAILS')
    expect(r.out).not.toContain(USER_PASSWORD)
  })

  test.skipIf(!hasScript)('short or mismatching passwords are usage errors and nothing is sent', async () => {
    const auth = fakeAuth('create')
    const env = { SUPABASE_URL: auth.url, SUPABASE_SERVICE_KEY: SERVICE_KEY }
    const short = await onTty(['site', 'user', 'add', 'me@example.com'], env, ['short', 'short'])
    const diff = await onTty(['site', 'user', 'add', 'me@example.com'], env, [USER_PASSWORD, USER_PASSWORD + 'x'])
    auth.stop()
    expect(short.code).toBe(2)
    expect(short.out).toContain('at least 12')
    expect(diff.code).toBe(2)
    expect(diff.out).toContain('do not match')
    expect(auth.hits).toHaveLength(0)
    expect(short.out + diff.out).not.toContain(USER_PASSWORD)
  })

  test.skipIf(!hasScript)('a refused key exits 1 without echoing the key', async () => {
    const auth = fakeAuth('deny')
    const r = await onTty(['site', 'user', 'add', 'me@example.com'], { SUPABASE_URL: auth.url, SUPABASE_SERVICE_KEY: SERVICE_KEY }, [USER_PASSWORD, USER_PASSWORD])
    auth.stop()
    expect(r.code).toBe(1)
    expect(r.out).toContain('401')
    expect(r.out).not.toContain(SERVICE_KEY)
    expect(r.out).not.toContain(USER_PASSWORD)
  })
})

// ------------------------------------------------------------ check

const PUB = 'sb_publishable_TESTONLYpub0123456789'
const SECRETS = [SERVICE_KEY, 'sk-ant-TESTONLYanthropic', 'edo-secret-TESTONLY']

interface World {
  schemaExposed: boolean
  tableExists: boolean
  anonRows: boolean
  bucket: 'private' | 'public' | 'missing'
  disableSignup: boolean
}

function fakeSupabase(w: World) {
  const srv = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch(req) {
      const u = new URL(req.url)
      const key = req.headers.get('apikey')
      if (u.pathname === '/auth/v1/settings') return Response.json({ disable_signup: w.disableSignup })
      if (u.pathname === '/storage/v1/bucket/edo-assets') {
        if (key !== SERVICE_KEY) return Response.json({ message: 'denied' }, { status: 401 })
        if (w.bucket === 'missing') return Response.json({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }, { status: 404 })
        return Response.json({ id: 'edo-assets', public: w.bucket === 'public' })
      }
      if (u.pathname === '/rest/v1/projects') {
        if (req.headers.get('accept-profile') !== 'edo') return Response.json({ code: 'PGRST205' }, { status: 404 })
        if (!w.schemaExposed) return Response.json({ code: 'PGRST106', message: 'Invalid schema: edo' }, { status: 406 })
        if (!w.tableExists) return Response.json({ code: 'PGRST205', message: 'not found' }, { status: 404 })
        if (key === SERVICE_KEY) return Response.json([{ id: 1 }])
        if (key === PUB) return w.anonRows ? Response.json([{ id: 1 }]) : Response.json({ code: '42501', message: 'permission denied' }, { status: 401 })
      }
      return new Response('nope', { status: 404 })
    },
  })
  return { url: `http://127.0.0.1:${srv.port}`, stop: () => srv.stop(true) }
}

const OK: World = { schemaExposed: true, tableExists: true, anonRows: false, bucket: 'private', disableSignup: true }

async function runCheck(w: World, env: Record<string, string> = {}) {
  const s = fakeSupabase(w)
  const r = await edo(process.cwd(), ['site', 'check'], {
    SUPABASE_URL: s.url,
    SUPABASE_KEY: PUB,
    SUPABASE_SERVICE_KEY: SERVICE_KEY,
    EDO_ALLOWED_EMAILS: 'me@example.com',
    ANTHROPIC_API_KEY: SECRETS[1]!,
    EDO_SECRET: SECRETS[2]!,
    EDO_SIGNUP: 'closed',
    ...env,
  })
  s.stop()
  return r
}

function noSecrets(r: { out: string; err: string }) {
  for (const s of [...SECRETS, PUB]) expect(r.out + r.err).not.toContain(s)
}

describe('site check', () => {
  test('all ok exits 0, prints one line per check, and shows at most 12 characters of the publishable key', async () => {
    const r = await runCheck(OK)
    expect(r.code).toBe(0)
    expect(r.out).not.toContain('FAIL')
    expect(r.out).toContain('sign-ups disabled')
    expect(r.out).toContain(PUB.slice(0, 12))
    noSecrets(r)
    const j = await runCheck(OK, { EDO_ALLOWED_EMAILS: '' })
    expect(j.code).toBe(1)
  })

  test('schema not exposed is told apart from a missing table', async () => {
    const a = await runCheck({ ...OK, schemaExposed: false })
    expect(a.code).toBe(1)
    expect(a.out).toContain('not exposed')
    const b = await runCheck({ ...OK, tableExists: false })
    expect(b.code).toBe(1)
    expect(b.out).toContain('is missing')
    expect(b.out).not.toContain('not exposed')
    noSecrets(a)
    noSecrets(b)
  })

  test('enabled sign-ups, a public bucket, and readable anon each fail', async () => {
    const s = await runCheck({ ...OK, disableSignup: false })
    expect(s.code).toBe(1)
    expect(s.out).toContain('Allow new users to sign up')
    const b = await runCheck({ ...OK, bucket: 'public' })
    expect(b.code).toBe(1)
    expect(b.out).toContain('bucket is public')
    const m = await runCheck({ ...OK, bucket: 'missing' })
    expect(m.out).toContain('does not exist')
    const a = await runCheck({ ...OK, anonRows: true })
    expect(a.code).toBe(1)
    expect(a.out).toContain('can read data')
    for (const r of [s, b, m, a]) noSecrets(r)
  })

  test('an open site (EDO_SIGNUP unset or open) turns the sign-up check around and requires the mail settings', async () => {
    const mail = { RESEND_API_KEY: 're_0123456789abcdefSECRET', EDO_MAIL_FROM: 'edo <no-reply@example.com>', EDO_MAIL_HOOK_SECRET: 'v1,whsec_MDEyMzQ1Njc4OWFiY2RlZg==' }
    const good = await runCheck({ ...OK, disableSignup: false }, { EDO_SIGNUP: 'open', ...mail })
    expect(good.code).toBe(0)
    expect(good.out).toContain('sign-ups enabled')
    expect(good.out).not.toContain('FAIL')
    expect(good.out + good.err).not.toContain(mail.RESEND_API_KEY)
    expect(good.out + good.err).not.toContain(mail.EDO_MAIL_HOOK_SECRET)
    const refused = await runCheck(OK, { EDO_SIGNUP: 'open', ...mail })
    expect(refused.code).toBe(1)
    expect(refused.out).toContain('turn on "Allow new users to sign up"')
    const noMail = await runCheck({ ...OK, disableSignup: false }, { EDO_SIGNUP: '' })
    expect(noMail.code).toBe(1)
    expect(noMail.out).toContain('RESEND_API_KEY, EDO_MAIL_FROM, EDO_MAIL_HOOK_SECRET not set')
    const half = await runCheck(OK, { RESEND_API_KEY: mail.RESEND_API_KEY })
    expect(half.code).toBe(1)
    expect(half.out).toContain('EDO_MAIL_FROM, EDO_MAIL_HOOK_SECRET not set')
  })

  test('missing optional keys only warn; --json lists the checks; an unreachable project fails', async () => {
    const r = await runCheck(OK, { ANTHROPIC_API_KEY: '', EDO_SECRET: '' })
    expect(r.code).toBe(0)
    expect(r.out).toContain('warn')
    const dead = await edo(process.cwd(), ['site', 'check', '--json'], { SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_KEY: PUB, SUPABASE_SERVICE_KEY: SERVICE_KEY, EDO_ALLOWED_EMAILS: 'a@b.co' })
    expect(dead.code).toBe(1)
    expect(dead.json.ok).toBe(false)
    expect(dead.json.checks[0]).toMatchObject({ name: 'project url', status: 'FAIL' })
    noSecrets(dead)
  })

  test('with EDO_DATABASE_URL it reports pending migrations', async () => {
    const d = await PGlite.create()
    const p = 20000 + Math.floor(Math.random() * 30000)
    const srv = new PGLiteSocketServer({ db: d, port: p, host: '127.0.0.1' })
    await srv.start()
    try {
      const r = await runCheck(OK, { EDO_DATABASE_URL: `postgres://postgres:${PASSWORD}@127.0.0.1:${p}/postgres`, EDO_MIGRATIONS_DIR: GOOD })
      expect(r.code).toBe(1)
      expect(r.out).toContain('2 pending')
      expect(r.out).not.toContain(PASSWORD)
    } finally {
      await srv.stop()
      await d.close()
    }
  })
})
