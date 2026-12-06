import { expect, test } from 'bun:test'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { patchBlock } from '../src/lib/skills.ts'
import { edo, project, tmp } from './helpers.ts'

const S = '<!-- edo:start -->'
const E = '<!-- edo:end -->'

test('patchBlock appends, replaces in place and refuses broken markers', () => {
  expect(patchBlock(null, 'x')).toBe(`${S}\nx\n${E}\n`)
  expect(patchBlock('# Mine\n', 'x')).toBe(`# Mine\n\n${S}\nx\n${E}\n`)
  const once = patchBlock('top\n', 'one')
  expect(patchBlock(once + 'bottom\n', 'two')).toBe(`top\n\n${S}\ntwo\n${E}\nbottom\n`)
  expect(() => patchBlock(`${S}\nno end`, 'x')).toThrow()
})

test('init creates the layout, installs skills and is idempotent', async () => {
  const dir = await tmp('My Cool App-')
  const r = await edo(dir, ['init', '--yes', '--json'])
  expect(r.code).toBe(0)
  expect(r.json.config.slug).toMatch(/^my-cool-app-/)
  expect(r.json.config.agents).toEqual(['claude'])
  expect(r.json.config.language).toBe('tr')
  for (const f of ['.edo/config.yaml', '.edo/backlog.md', '.edo/state.json', '.edo/lessons']) expect(await Bun.file(join(dir, f)).exists() || (await readdir(join(dir, f))).length >= 0).toBe(true)
  expect(JSON.parse(await readFile(join(dir, '.edo/state.json'), 'utf8'))).toEqual({ lessons: {} })
  expect(await readFile(join(dir, '.claude/skills/edo-lesson/reference/style.md'), 'utf8')).toBe('style notes\n')
  expect(await readFile(join(dir, 'CLAUDE.md'), 'utf8')).toContain('Write lessons with the edo skills.')

  const snapshot = async () => [await readFile(join(dir, '.edo/config.yaml'), 'utf8'), await readFile(join(dir, 'CLAUDE.md'), 'utf8')]
  const before = await snapshot()
  await writeFile(join(dir, '.edo/backlog.md'), 'my own notes\n')
  expect((await edo(dir, ['init', '--yes'])).code).toBe(0)
  expect(await snapshot()).toEqual(before)
  expect(await readFile(join(dir, '.edo/backlog.md'), 'utf8')).toBe('my own notes\n')
})

test('init keeps everything outside the markers in an existing instructions file', async () => {
  const dir = await tmp()
  await writeFile(join(dir, 'CLAUDE.md'), `# Project rules\n\nUse tabs.\n\n${S}\nOLD BLOCK\n${E}\n\n## After\nkeep me\n`)
  expect((await edo(dir, ['init', '--yes', '--slug', 'a', '--title', 'A'])).code).toBe(0)
  const text = await readFile(join(dir, 'CLAUDE.md'), 'utf8')
  expect(text).toBe(`# Project rules\n\nUse tabs.\n\n${S}\n## edo\n\nWrite lessons with the edo skills.\n${E}\n\n## After\nkeep me\n`)

  const plain = await tmp()
  await writeFile(join(plain, 'CLAUDE.md'), '# Only mine\n')
  await edo(plain, ['init', '--yes', '--slug', 'a', '--title', 'A'])
  expect(await readFile(join(plain, 'CLAUDE.md'), 'utf8')).toStartWith('# Only mine\n\n' + S)
})

test('init refuses to touch a file with unbalanced markers', async () => {
  const dir = await tmp()
  await writeFile(join(dir, 'CLAUDE.md'), `mine\n${S}\nhalf`)
  const r = await edo(dir, ['init', '--yes', '--slug', 'a', '--title', 'A'])
  expect(r.code).toBe(1)
  expect(await readFile(join(dir, 'CLAUDE.md'), 'utf8')).toBe(`mine\n${S}\nhalf`)
})

test('skillsDir null copies skills to .edo/skills and says so in the block', async () => {
  const dir = await tmp()
  const r = await edo(dir, ['init', '--yes', '--slug', 'a', '--title', 'A', '--agents', 'codex,antigravity', '--json'])
  expect(r.code).toBe(0)
  expect(await Bun.file(join(dir, '.edo/skills/edo-lesson/SKILL.md')).exists()).toBe(true)
  expect(await Bun.file(join(dir, '.claude')).exists()).toBe(false)
  expect(await readFile(join(dir, 'AGENTS.md'), 'utf8')).toContain('.edo/skills/')
  expect(await readFile(join(dir, '.agent/rules/edo.md'), 'utf8')).not.toContain('.edo/skills/')
  expect(await Bun.file(join(dir, '.agent/skills/edo-backlog/SKILL.md')).exists()).toBe(true)
  const again = await edo(dir, ['init', '--yes', '--json'])
  expect(again.json.config.agents).toEqual(['codex', 'antigravity'])
})

test('bad flags exit 2 and a malformed manifest exits 1 with a clear message', async () => {
  const dir = await tmp()
  expect((await edo(dir, ['init', '--agents', 'emacs'])).code).toBe(2)
  expect((await edo(dir, ['init', '--bogus'])).code).toBe(2)
  const bad = await tmp()
  await mkdir(join(bad, 'skills'))
  await writeFile(join(bad, 'skills/manifest.json'), JSON.stringify({ version: '1', skills: [], agents: {} }))
  const r = await edo(dir, ['init', '--yes'], { EDO_SKILLS_DIR: join(bad, 'skills') })
  expect(r.code).toBe(1)
  expect(r.err).toContain('manifest.json is malformed')
})

test('update reinstalls skills and records the version', async () => {
  const dir = await project()
  await writeFile(join(dir, '.claude/skills/edo-lesson/SKILL.md'), 'tampered')
  const r = await edo(dir, ['update', '--json'])
  expect(r.code).toBe(0)
  expect(await readFile(join(dir, '.claude/skills/edo-lesson/SKILL.md'), 'utf8')).toContain('Fixture skill.')
  expect(await readFile(join(dir, '.edo/config.yaml'), 'utf8')).toContain('9.9.9')
})
