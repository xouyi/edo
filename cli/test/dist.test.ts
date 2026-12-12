import { beforeAll, expect, test } from 'bun:test'
import { cp, mkdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmp } from './helpers.ts'

// Runs the BUILT bundle from a copy laid out like an installed package (no src/, no repository around it),
// so the skills it finds are the ones shipped inside the package.
const cli = resolve(import.meta.dir, '..')
let pkgDir = ''

beforeAll(async () => {
  const build = Bun.spawn(['bun', join(cli, 'scripts/build.ts')], { stdout: 'pipe', stderr: 'pipe' })
  const err = await new Response(build.stderr).text()
  expect(await build.exited, err).toBe(0)
  pkgDir = join(await tmp('edo-installed-'), 'node_modules/@xouyi/edo')
  await mkdir(pkgDir, { recursive: true })
  for (const f of ['package.json', 'dist', 'skills', 'migrations']) await cp(join(cli, f), join(pkgDir, f), { recursive: true })
}, 60_000)

async function run(cwd: string, args: string[]) {
  const p = Bun.spawn(['bun', join(pkgDir, 'dist/edo.js'), ...args], {
    cwd,
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
    env: { PATH: process.env.PATH ?? '', HOME: cwd, XDG_CONFIG_HOME: join(cwd, '.xdg') },
  })
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()])
  return { code: await p.exited, out, err }
}

test('dist/edo.js prints the package version and help', async () => {
  const version = (await Bun.file(join(cli, 'package.json')).json()).version
  const v = await run(pkgDir, ['--version'])
  expect(v.out.trim()).toBe(version)
  const h = await run(pkgDir, ['--help'])
  expect(h.code).toBe(0)
  expect(h.out).toContain('Usage: edo <command>')
})

test('dist/edo.js starts with the bun shebang and bundles its workspace dependencies', async () => {
  const text = await readFile(join(cli, 'dist/edo.js'), 'utf8')
  expect(text.startsWith('#!/usr/bin/env bun\n')).toBe(true)
  expect(text).not.toMatch(/from ["']@edo\/format/)
  expect(text).not.toMatch(/from ["'](yaml|zod)["']/)
})

test('init from the bundle finds the shipped skills and records the matching version', async () => {
  const dir = await tmp()
  const r = await run(dir, ['init', '--yes', '--slug', 'bundled', '--title', 'Bundled', '--agents', 'claude,codex'])
  expect(r.err).toBe('')
  expect(r.code).toBe(0)
  const version = (await Bun.file(join(cli, 'package.json')).json()).version
  expect(await readFile(join(dir, '.edo/config.yaml'), 'utf8')).toContain(version)
  expect(await Bun.file(join(dir, '.claude/skills/edo-lesson/SKILL.md')).exists()).toBe(true)
  expect(await Bun.file(join(dir, '.agents/skills/edo-revise/SKILL.md')).exists()).toBe(true)
  expect(await readFile(join(dir, 'AGENTS.md'), 'utf8')).toContain('<!-- edo:start -->')
})

test('the skills bundle version equals the CLI version', async () => {
  const pkg = await Bun.file(join(cli, 'package.json')).json()
  const manifest = await Bun.file(join(cli, '../skills/manifest.json')).json()
  expect(manifest.version).toBe(pkg.version)
})
