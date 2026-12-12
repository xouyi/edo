// Packs the CLI exactly as `npm publish` would, installs the tarball into an empty scratch project with Bun, and runs the
// INSTALLED binary: version, help, init with every agent, new + validate, and `site setup --dry-run` against a throwaway
// Postgres (PGlite over a socket) to show the packaged migrations are found. Needs a prior build: `bun run build:cli`.
// Usage: bun cli/scripts/smoke.ts [--keep]   (--keep leaves the scratch folder for inspection)
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'

const cli = resolve(import.meta.dir, '..')
const repo = resolve(cli, '..')
const keep = process.argv.includes('--keep')
const scratch = await mkdtemp(join(tmpdir(), 'edo-smoke-'))
let failures = 0

const ok = (cond: boolean, what: string, detail = '') => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}${!cond && detail ? `\n       ${detail.trim().split('\n').join('\n       ')}` : ''}`)
  if (!cond) failures++
}

async function sh(cwd: string, cmd: string[], env: Record<string, string> = {}) {
  const p = Bun.spawn(cmd, { cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', env: { PATH: process.env.PATH ?? '', HOME: scratch, XDG_CONFIG_HOME: join(scratch, '.xdg'), ...env } })
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()])
  return { code: await p.exited, out, err }
}

try {
  const pkg = await Bun.file(join(cli, 'package.json')).json()
  const manifest = await Bun.file(join(repo, 'skills', 'manifest.json')).json()

  // 1. pack
  const packDir = join(scratch, 'pack')
  await Bun.$`mkdir -p ${packDir}`.quiet()
  const pack = await sh(cli, ['bun', 'pm', 'pack', '--destination', packDir, '--quiet'])
  const tgz = (await readdir(packDir)).find((n) => n.endsWith('.tgz'))
  ok(pack.code === 0 && !!tgz, 'bun pm pack', pack.err)
  if (!tgz) throw new Error('no tarball')

  // 2. install into an empty project
  const app = join(scratch, 'app')
  await Bun.$`mkdir -p ${app}`.quiet()
  await writeFile(join(app, 'package.json'), '{"name":"smoke-app","private":true}\n')
  const add = await sh(app, ['bun', 'add', join(packDir, tgz)])
  ok(add.code === 0, 'bun add <tarball> in an empty project', add.err)
  const bin = join(app, 'node_modules', '.bin', 'edo')
  const edo = (cwd: string, args: string[], env: Record<string, string> = {}) => sh(cwd, [bin, ...args], env)

  // 3. version and help
  const v = await edo(app, ['--version'])
  ok(v.code === 0 && v.out.trim() === pkg.version, `edo --version prints ${pkg.version}`, v.out + v.err)
  const h = await edo(app, ['--help'])
  ok(h.code === 0 && h.out.includes('site setup'), 'edo --help lists the commands', h.out + h.err)

  // 4. init for every agent: skills and instruction blocks where the manifest says
  const proj = join(scratch, 'proj')
  await Bun.$`mkdir -p ${proj}`.quiet()
  const init = await edo(proj, ['init', '--yes', '--agents', 'claude,codex,antigravity', '--slug', 'smoke', '--title', 'Smoke'])
  ok(init.code === 0, 'edo init --yes --agents claude,codex,antigravity', init.err + init.out)
  for (const [agent, cfg] of Object.entries<any>(manifest.agents)) {
    for (const s of manifest.skills) {
      ok(await Bun.file(join(proj, cfg.skillsDir, s, 'SKILL.md')).exists(), `${agent}: ${cfg.skillsDir}/${s}/SKILL.md`)
    }
    const text = await readFile(join(proj, cfg.instructionsFile), 'utf8').catch(() => '')
    ok(text.includes('<!-- edo:start -->') && text.includes('<!-- edo:end -->'), `${agent}: edo block in ${cfg.instructionsFile}`)
  }
  ok((await readFile(join(proj, '.edo/config.yaml'), 'utf8')).includes(manifest.version), '.edo/config.yaml records the skills version')

  // 5. new + validate
  const nw = await edo(proj, ['new', 'x'])
  ok(nw.code === 0, 'edo new x', nw.err + nw.out)
  const scaffold = await edo(proj, ['validate', '--offline'])
  ok(scaffold.code === 1 && (scaffold.err + scaffold.out).includes('TODO(edo)'), 'edo validate --offline rejects the unfinished scaffold', scaffold.err + scaffold.out)
  await writeFile(join(proj, '.edo/lessons/x/lesson.md'), '---\ntitle: "Smoke lesson"\nsummary: "One short summary."\nminutes: 5\ncreated: 2026-01-01\n---\n\nThis explains one thing in plain words.\n')
  const val = await edo(proj, ['validate', '--offline'])
  ok(val.code === 0, 'edo validate --offline accepts a finished lesson', val.err + val.out)

  // 6. site setup --dry-run against a throwaway Postgres: finds the packaged migrations
  const db = await PGlite.create()
  await db.exec('create role authenticator')
  const port = 20000 + Math.floor(Math.random() * 30000)
  const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' })
  await server.start()
  try {
    const dry = await edo(proj, ['site', 'setup', '--dry-run'], { EDO_DATABASE_URL: `postgres://postgres:x@127.0.0.1:${port}/postgres` })
    const shipped = (await readdir(join(cli, 'migrations'))).filter((n) => n.endsWith('.sql')).sort()
    ok(dry.code === 0 && shipped.every((n) => dry.out.includes(n)), `edo site setup --dry-run lists the ${shipped.length} packaged migrations`, dry.out + dry.err)
    console.log(dry.out.trim().split('\n').map((l) => `       ${l}`).join('\n'))
  } finally {
    await server.stop()
    await db.close()
  }

  // 7. Node gets a clear message, not a stack trace
  const node = await sh(app, ['node', join(app, 'node_modules/@xouyi/edo/dist/edo.js'), '--version'])
  if (node.code === 127 || /not found/.test(node.err)) console.log('skip node check (node not installed)')
  else ok(node.code !== 0 && node.err.includes('needs the Bun runtime'), 'running with Node explains that Bun is required', node.err)
} finally {
  if (keep) console.log(`scratch folder kept: ${scratch}`)
  else await rm(scratch, { recursive: true, force: true })
}

console.log(failures ? `\n${failures} smoke check(s) failed` : '\nsmoke test passed')
process.exit(failures ? 1 : 0)
