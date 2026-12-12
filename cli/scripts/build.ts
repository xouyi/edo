// Builds the publishable package: dist/edo.js (CLI + @edo/format + yaml + zod in one file), skills/ and migrations/.
// Run from anywhere: `bun cli/scripts/build.ts` (also the `build` / `prepack` script of cli/package.json).
import { chmod, cp, mkdir, readdir, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const cli = resolve(import.meta.dir, '..')
const repo = resolve(cli, '..')
const fail = (m: string): never => {
  console.error(`build: ${m}`)
  process.exit(1)
}

const pkg = await Bun.file(join(cli, 'package.json')).json()
const manifest = await Bun.file(join(repo, 'skills', 'manifest.json')).json()
if (manifest.version !== pkg.version) {
  fail(`skills/manifest.json is version ${manifest.version} but cli/package.json is ${pkg.version}; they are released together (see docs/RELEASING.md)`)
}

await rm(join(cli, 'dist'), { recursive: true, force: true })
const result = await Bun.build({ entrypoints: [join(cli, 'src/index.ts')], outdir: join(cli, 'dist'), naming: 'edo.js', target: 'bun', minify: false })
if (!result.success) {
  for (const log of result.logs) console.error(String(log))
  fail('bundling failed')
}
const out = join(cli, 'dist', 'edo.js')
const text = await Bun.file(out).text()
if (!text.startsWith('#!/usr/bin/env bun\n')) await Bun.write(out, '#!/usr/bin/env bun\n' + text)
await chmod(out, 0o755)

// Data the CLI reads at runtime. Build output, git-ignored, shipped through "files".
await rm(join(cli, 'skills'), { recursive: true, force: true })
await cp(join(repo, 'skills'), join(cli, 'skills'), { recursive: true, filter: (src) => src !== join(repo, 'skills', 'README.md') })
await rm(join(cli, 'migrations'), { recursive: true, force: true })
await mkdir(join(cli, 'migrations'), { recursive: true })
const sql = (await readdir(join(repo, 'supabase', 'migrations'))).filter((n) => n.endsWith('.sql')).sort()
if (!sql.length) fail('no supabase/migrations/*.sql found')
for (const n of sql) await cp(join(repo, 'supabase', 'migrations', n), join(cli, 'migrations', n))

await cp(join(repo, 'LICENSE'), join(cli, 'LICENSE')) // npm only packs files inside cli/

console.log(`built cli/dist/edo.js (${(text.length / 1024).toFixed(0)} KiB), ${manifest.skills.length} skills, ${sql.length} migrations, version ${pkg.version}`)
