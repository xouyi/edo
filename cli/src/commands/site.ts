import { parse } from '../lib/args.ts'
import { CliError, UsageError } from '../lib/errors.ts'
import { askSecret, emit, isTTY } from '../lib/io.ts'
import {
  DASHBOARD_STEPS,
  applyExpose,
  connect,
  findMigrationsDir,
  grantServiceRole,
  migrate,
  pendingMigrations,
  pgFailure,
  planExpose,
} from '../lib/migrate.ts'
import { type Env, keyHeaders, loadEnv, projectUrl, scrub } from '../lib/siteenv.ts'

export const usage = `edo site setup [--env-file <path>] [--dry-run] [--skip-expose] [--json]
edo site user add <email> [--env-file <path>] [--json]
edo site check [--env-file <path>] [--json]

Administration of the Supabase project behind your edo site. Values come from the environment or a dotenv file (--env-file).

setup      Applies the SQL migrations to the "edo" schema and exposes the schema to the Data API.
           Needs EDO_DATABASE_URL (a Postgres connection string; never a flag, it holds the password).
           When it is not set and this is a terminal, it is asked for with hidden input.
           --dry-run lists what would be applied and changes nothing. --skip-expose leaves the Data API settings alone.
user add   Creates a confirmed login through the Auth admin API. Needs SUPABASE_URL and SUPABASE_SERVICE_KEY.
           The password is typed at a hidden prompt (twice, at least 12 characters). Interactive only.
check      Read-only diagnosis. Reads SUPABASE_URL, SUPABASE_KEY, SUPABASE_SERVICE_KEY, EDO_ALLOWED_EMAILS,
           optionally ANTHROPIC_API_KEY, EDO_SECRET and EDO_DATABASE_URL. Exit 1 if a required check fails.`

export async function run(argv: string[]): Promise<number> {
  const [sub, ...rest] = argv
  if (sub === 'setup') return setup(rest)
  if (sub === 'check') return check(rest)
  if (sub === 'user') {
    if (rest[0] !== 'add') throw new UsageError('usage: edo site user add <email>')
    return userAdd(rest.slice(1))
  }
  throw new UsageError('usage: edo site <setup | user add <email> | check> (see edo site --help)')
}

// ---------------------------------------------------------------- setup

async function setup(argv: string[]): Promise<number> {
  const { values } = parse(argv, { 'env-file': { type: 'string' }, 'dry-run': { type: 'boolean' }, 'skip-expose': { type: 'boolean' } }, { max: 0 })
  const env = await loadEnv(values['env-file'])
  let url = env.EDO_DATABASE_URL
  if (!url) {
    if (!isTTY()) throw new UsageError('EDO_DATABASE_URL is not set (environment or --env-file), and stdin is not a terminal, so edo cannot ask')
    url = await askSecret('Database connection string (hidden): ')
  }
  const dir = await findMigrationsDir(env)
  const { sql, target, close } = await connect(url)
  const note: string[] = []
  try {
    if (values['dry-run']) {
      const pending = await pendingMigrations(sql, dir)
      const plan = values['skip-expose'] ? null : await planExpose(sql)
      const exposeLine = !plan
        ? 'Data API exposure: skipped (--skip-expose)'
        : !plan.supported
          ? 'Data API exposure: no "authenticator" role, this does not look like a Supabase database; nothing would change'
          : plan.alreadyExposed
            ? 'Data API exposure: "edo" is already exposed'
            : `Data API exposure: would set pgrst.db_schemas to "${plan.next.join(', ')}" on role authenticator and notify PostgREST`
      const lines = [
        `dry run against ${target}: nothing was changed`,
        pending.length ? `would apply ${pending.length} migration(s):\n${pending.map((n) => `  ${n}`).join('\n')}` : 'no pending migrations',
        'would create schema edo and edo.schema_migrations if missing',
        exposeLine,
      ]
      emit(values.json, { ok: true, dryRun: true, target, pending, expose: plan }, lines.join('\n'))
      return 0
    }

    const r = await migrate(sql, dir)
    if (r.failed) {
      const f = r.failed
      const lines = [
        ...r.applied.map((n) => `applied ${n}`),
        `FAILED ${f.file}: ${f.message}${f.code ? ` (SQLSTATE ${f.code})` : ''}`,
        ...(f.detail ? [`  detail: ${f.detail}`] : []),
        ...(f.hint ? [`  hint: ${f.hint}`] : []),
        `${f.file} was rolled back. ${r.applied.length ? 'Earlier files stay applied.' : 'Nothing was applied.'} Fix it and run the command again.`,
      ]
      emit(values.json, { ok: false, target, applied: r.applied, failed: f }, lines.join('\n'))
      return 1
    }
    note.push(...r.applied.map((n) => `applied ${n}`))
    note.push(r.applied.length ? `${r.applied.length} migration(s) applied on ${target}` : `nothing to apply on ${target}: all ${r.alreadyApplied} migration(s) are already recorded`)

    const exposure = await expose(sql, values['skip-expose'] === true)
    note.push(...exposure.lines)
    note.push('', 'Next steps:', '  edo site user add <your-email>   create your login (then add it to EDO_ALLOWED_EMAILS)', '  edo site check                   verify the project and the site configuration')
    emit(values.json, { ok: true, target, applied: r.applied, alreadyApplied: r.alreadyApplied, expose: exposure.json }, note.join('\n'))
    return 0
  } finally {
    await close().catch(() => {})
  }
}

async function expose(sql: Parameters<typeof planExpose>[0], skip: boolean): Promise<{ lines: string[]; json: object }> {
  const manual = (why: string) => ({
    lines: [`Data API: ${why}`, 'You must do this yourself:', ...DASHBOARD_STEPS.map((s) => `  - ${s}`)],
    json: { status: 'manual', reason: why, steps: DASHBOARD_STEPS },
  })
  if (skip) return manual('skipped (--skip-expose)')
  const plan = await planExpose(sql)
  if (!plan.supported) return manual('no "authenticator" role here, so this is not a Supabase database')
  try {
    const granted = await grantServiceRole(sql)
    const lines = [granted ? 'granted the schema to service_role (anon gets nothing)' : 'role service_role not found, grants skipped']
    if (plan.alreadyExposed) {
      await sql.unsafe("notify pgrst, 'reload schema'")
      lines.push('Data API: "edo" was already exposed; asked PostgREST to reload its schema. Nothing for you to click.')
      return { lines, json: { status: 'already', schemas: plan.current } }
    }
    await applyExpose(sql, plan)
    lines.push(`Data API: set pgrst.db_schemas to "${plan.next.join(', ')}" on role authenticator and notified PostgREST (reload config, reload schema). Nothing for you to click.`)
    lines.push('Note: from now on this role setting, not the dashboard "Exposed schemas" field, decides. To hand control back to the dashboard: alter role authenticator reset pgrst.db_schemas;')
    if (!plan.hadOverride) lines.push(`Note: no earlier override existed, so the list started from the default (${plan.current.join(', ')}). If you had exposed other schemas in the dashboard, add them back with the same SQL.`)
    return { lines, json: { status: 'done', previous: plan.current, schemas: plan.next, hadOverride: plan.hadOverride } }
  } catch (e) {
    const m = manual(`could not change the authenticator role (${pgFailure(e).message})`)
    return m
  }
}

// ---------------------------------------------------------------- user add

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function userAdd(argv: string[]): Promise<number> {
  const { values, positionals } = parse(argv, { 'env-file': { type: 'string' } }, { min: 1, max: 1 })
  const email = positionals[0]!.trim().toLowerCase()
  if (!EMAIL.test(email)) throw new UsageError(`"${positionals[0]}" is not an e-mail address`)
  if (!isTTY()) throw new UsageError('"edo site user add" asks for the password at a hidden prompt, so it must be run interactively in a terminal')
  const env = await loadEnv(values['env-file'])
  const base = projectUrl(env.SUPABASE_URL)
  const key = env.SUPABASE_SERVICE_KEY
  if (!key) throw new UsageError('SUPABASE_SERVICE_KEY is not set (environment or --env-file)')

  const password = await askSecret('Password for the new login (hidden, at least 12 characters): ', false)
  if (password.length < 12) throw new UsageError('the password must have at least 12 characters')
  if ((await askSecret('Repeat the password: ', false)) !== password) throw new UsageError('the passwords do not match')

  let res: Response
  try {
    res = await fetch(`${base}/auth/v1/admin/users`, {
      method: 'POST',
      headers: { ...keyHeaders(key), 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, email_confirm: true }),
      signal: AbortSignal.timeout(15_000),
    })
  } catch (e) {
    throw new CliError(`cannot reach ${new URL(base).host}: ${scrub((e as Error).message, [key, password])}`)
  }
  const body: any = await res.json().catch(() => ({}))
  const reminder = `Now add ${email} to EDO_ALLOWED_EMAILS on the site: locally in site/.env and in your hosting provider's environment variables. Without it the login is refused.`
  if (res.ok) {
    emit(values.json, { ok: true, created: true, email, reminder }, `created ${email} (e-mail confirmed, no mail sent)\n${reminder}`)
    return 0
  }
  const code = String(body.error_code ?? body.code ?? '')
  if (res.status === 422 && (code === 'email_exists' || code === 'user_already_exists' || /already/i.test(String(body.msg ?? body.message ?? '')))) {
    emit(values.json, { ok: true, created: false, email, reminder }, `${email} already exists; nothing changed (the password was not touched)\n${reminder}`)
    return 0
  }
  const why = scrub(String(body.msg ?? body.message ?? body.error_description ?? body.error ?? 'no details'), [key, password])
  throw new CliError(`the Auth server refused the request (HTTP ${res.status}${code ? `, ${code}` : ''}): ${why}${res.status === 401 || res.status === 403 ? '. Is SUPABASE_SERVICE_KEY the secret / service_role key?' : ''}`)
}

// ---------------------------------------------------------------- check

type Status = 'ok' | 'FAIL' | 'warn' | 'skipped'
interface Check {
  name: string
  status: Status
  message: string
  required: boolean
}

const TABLE = 'projects'
const BUCKET = 'edo-assets'

async function call(url: string, headers: Record<string, string>): Promise<{ status: number; body: any } | { error: string }> {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) })
    const text = await res.text()
    let body: any = null
    try {
      body = JSON.parse(text)
    } catch {}
    return { status: res.status, body }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

async function check(argv: string[]): Promise<number> {
  const { values } = parse(argv, { 'env-file': { type: 'string' } }, { max: 0 })
  const env = await loadEnv(values['env-file'])
  const checks: Check[] = []
  const add = (name: string, status: Status, message: string, required = true) => checks.push({ name, status, message, required })
  const secrets = [env.SUPABASE_KEY, env.SUPABASE_SERVICE_KEY, env.ANTHROPIC_API_KEY, env.EDO_SECRET, env.EDO_DATABASE_URL, env.RESEND_API_KEY, env.EDO_MAIL_HOOK_SECRET]
  // The site's rule: exactly `closed` closes sign-up, unset or anything else is open.
  const open = (env.EDO_SIGNUP ?? '').trim().toLowerCase() !== 'closed'
  const safe = (s: string) => scrub(s, secrets)

  let base: string | null = null
  try {
    base = projectUrl(env.SUPABASE_URL)
  } catch (e) {
    add('project url', 'FAIL', (e as Error).message)
  }
  const pub = env.SUPABASE_KEY
  const svc = env.SUPABASE_SERVICE_KEY
  if (base) {
    const probe = await call(`${base}/auth/v1/settings`, pub ? keyHeaders(pub) : svc ? keyHeaders(svc) : {})
    if ('error' in probe) add('project url', 'FAIL', `${new URL(base).host} does not answer (${safe(probe.error)}). Check SUPABASE_URL (Project Settings > API > Project URL).`)
    else add('project url', 'ok', `${new URL(base).host} answers (HTTP ${probe.status})`)
  } else {
    add('project url', 'skipped', 'depends on SUPABASE_URL', false)
  }

  // Data API with the service key
  if (!base) add('schema edo (service key)', 'skipped', 'needs SUPABASE_URL')
  else if (!svc) add('schema edo (service key)', 'FAIL', 'SUPABASE_SERVICE_KEY is not set')
  else {
    const r = await call(`${base}/rest/v1/${TABLE}?select=*&limit=1`, { ...keyHeaders(svc), 'accept-profile': 'edo' })
    const code = 'error' in r ? '' : String(r.body?.code ?? '')
    if ('error' in r) add('schema edo (service key)', 'FAIL', safe(r.error))
    else if (r.status >= 200 && r.status < 300) add('schema edo (service key)', 'ok', `reachable through the Data API, table ${TABLE} answers`)
    else if (code === 'PGRST106') add('schema edo (service key)', 'FAIL', 'the schema "edo" is not exposed. Run "edo site setup", or add "edo" to Exposed schemas (dashboard > Project Settings > API).')
    else if (code === 'PGRST205' || code === '42P01') add('schema edo (service key)', 'FAIL', `schema is exposed but table edo.${TABLE} is missing. Run "edo site setup" to apply the migrations.`)
    else if (code === '42501') add('schema edo (service key)', 'FAIL', 'permission denied for the service key. Run "edo site setup" (it grants the schema to service_role) and check SUPABASE_SERVICE_KEY is the secret key.')
    else if (r.status === 401 || r.status === 403) add('schema edo (service key)', 'FAIL', `the key was refused (HTTP ${r.status}). Check SUPABASE_SERVICE_KEY.`)
    else add('schema edo (service key)', 'FAIL', `unexpected answer HTTP ${r.status}${code ? ` ${code}` : ''}`)
  }

  // anon sees nothing
  const keyNote = pub ? ` (key ${pub.slice(0, 12)}...)` : ''
  if (!base) add('anon sees nothing', 'skipped', 'needs SUPABASE_URL')
  else if (!pub) add('anon sees nothing', 'FAIL', 'SUPABASE_KEY (publishable key) is not set')
  else {
    const r = await call(`${base}/rest/v1/${TABLE}?select=*&limit=1`, { ...keyHeaders(pub), 'accept-profile': 'edo' })
    const code = 'error' in r ? '' : String(r.body?.code ?? '')
    if ('error' in r) add('anon sees nothing', 'FAIL', safe(r.error))
    else if (r.status >= 200 && r.status < 300) {
      if (Array.isArray(r.body) && r.body.length === 0) add('anon sees nothing', 'ok', `no rows without a session${keyNote}`)
      else add('anon sees nothing', 'FAIL', `the publishable key can read data${keyNote}. Revoke anon: revoke all on all tables in schema edo from anon;`)
    } else if (r.status === 401 || r.status === 403 || code === '42501') add('anon sees nothing', 'ok', `anon is denied${keyNote}`)
    else if (code === 'PGRST106' || code === 'PGRST205' || code === '42P01') add('anon sees nothing', 'skipped', 'schema or table not reachable yet (see above)', false)
    else add('anon sees nothing', 'FAIL', `unexpected answer HTTP ${r.status}${code ? ` ${code}` : ''}${keyNote}`)
  }

  // bucket
  if (!base) add(`bucket ${BUCKET}`, 'skipped', 'needs SUPABASE_URL')
  else if (!svc) add(`bucket ${BUCKET}`, 'FAIL', 'SUPABASE_SERVICE_KEY is not set')
  else {
    const r = await call(`${base}/storage/v1/bucket/${BUCKET}`, keyHeaders(svc))
    if ('error' in r) add(`bucket ${BUCKET}`, 'FAIL', safe(r.error))
    else if (r.status >= 200 && r.status < 300) {
      if (r.body?.public === false) add(`bucket ${BUCKET}`, 'ok', 'exists and is private')
      else add(`bucket ${BUCKET}`, 'FAIL', 'the bucket is public. Dashboard > Storage > edo-assets > edit > turn "Public bucket" off.')
    } else if (r.status === 404 || /not found/i.test(String(r.body?.message ?? r.body?.error ?? ''))) add(`bucket ${BUCKET}`, 'FAIL', 'the bucket does not exist. Run "edo site setup", or create a private bucket named edo-assets (dashboard > Storage).')
    else add(`bucket ${BUCKET}`, 'FAIL', `unexpected answer HTTP ${r.status}`)
  }

  // sign-ups: Supabase must agree with EDO_SIGNUP
  const anyKey = pub ?? svc
  const signups = open ? 'sign-ups enabled' : 'sign-ups disabled'
  if (!base || !anyKey) add(signups, 'skipped', 'needs SUPABASE_URL and a key')
  else {
    const r = await call(`${base}/auth/v1/settings`, keyHeaders(anyKey))
    const off = 'error' in r ? undefined : r.body?.disable_signup
    if ('error' in r) add(signups, 'FAIL', safe(r.error))
    else if (typeof off !== 'boolean') add(signups, 'FAIL', `could not read disable_signup (HTTP ${r.status})`)
    else if (open) add(signups, off ? 'FAIL' : 'ok', off ? 'the site is open (EDO_SIGNUP is not closed) but Supabase refuses new users. Dashboard > Authentication > Sign In / Providers > turn on "Allow new users to sign up".' : 'EDO_SIGNUP=open and Supabase accepts new users')
    else add(signups, off ? 'ok' : 'FAIL', off ? 'public sign-ups are off' : 'public sign-ups are enabled. Dashboard > Authentication > Sign In / Providers > turn off "Allow new users to sign up" (or set EDO_SIGNUP=open if the site is meant to be open).')
  }

  // site configuration
  const allowed = (env.EDO_ALLOWED_EMAILS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (allowed.length) add('EDO_ALLOWED_EMAILS', 'ok', `${allowed.length} address(es)${open ? ' (the owners)' : ''}`)
  else if (open) add('EDO_ALLOWED_EMAILS', 'warn', 'empty: no owner account, so nobody uses the server\'s Claude key', false)
  else add('EDO_ALLOWED_EMAILS', 'FAIL', 'empty: nobody can sign in. Set it to a comma-separated list in site/.env and in the hosting provider.')
  add('ANTHROPIC_API_KEY', env.ANTHROPIC_API_KEY ? 'ok' : 'warn', env.ANTHROPIC_API_KEY ? 'set' : 'not set: the AI features stay off (optional)', false)
  add('EDO_SECRET', env.EDO_SECRET ? 'ok' : 'warn', env.EDO_SECRET ? 'set' : 'not set (needed for the features that sign or encrypt server-side)', false)

  // account e-mails through Resend: needed on an open site, optional on a closed one, never half set
  const mailMissing = ['RESEND_API_KEY', 'EDO_MAIL_FROM', 'EDO_MAIL_HOOK_SECRET'].filter((k) => !(env[k] ?? '').trim())
  if (!mailMissing.length) add('account e-mail', 'ok', 'Resend is configured (the Send Email hook in Supabase must point at this site)')
  else if (open || mailMissing.length < 3) add('account e-mail', 'FAIL', `${mailMissing.join(', ')} not set${open ? ': an open site needs to send confirmation e-mails' : ''}. See site/README.md, "E-mail with Resend".`)
  else add('account e-mail', 'skipped', 'Resend not configured (optional on a closed site)', false)

  // optional: pending migrations
  if (!env.EDO_DATABASE_URL) add('pending migrations', 'skipped', 'EDO_DATABASE_URL not set', false)
  else {
    try {
      const dir = await findMigrationsDir(env)
      const c = await connect(env.EDO_DATABASE_URL)
      try {
        const pending = await pendingMigrations(c.sql, dir)
        add('pending migrations', pending.length ? 'FAIL' : 'ok', pending.length ? `${pending.length} pending on ${c.target}. Run "edo site setup".` : `none pending on ${c.target}`)
      } finally {
        await c.close().catch(() => {})
      }
    } catch (e) {
      add('pending migrations', 'FAIL', safe((e as Error).message))
    }
  }

  const failed = checks.filter((c) => c.status === 'FAIL' && c.required)
  const lines = checks.map((c) => `${c.status.padEnd(7)} ${c.name}: ${c.message}`)
  lines.push('', failed.length ? `${failed.length} required check(s) failed` : 'all required checks passed')
  emit(values.json, { ok: failed.length === 0, checks: checks.map(({ name, status, message }) => ({ name, status, message })) }, lines.join('\n'))
  return failed.length ? 1 : 0
}
