import { afterAll, beforeAll, expect, test } from 'bun:test'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { API_KEY, LESSON, edo, fakeSite, project, sha, writeLesson } from './helpers.ts'

const site = fakeSite()
afterAll(() => site.stop())

test('login verifies with GET /me, saves 0600 and never prints the key', async () => {
  const dir = await project()
  const bad = await edo(dir, ['login', '--site', site.site, '--key', 'edo_wrongwrongwrongwrong'])
  expect(bad.code).toBe(1)
  expect(bad.err).toContain('rejected')
  const r = await edo(dir, ['login', '--site', site.site, '--key', API_KEY, '--json'])
  expect(r.code).toBe(0)
  expect(r.out).not.toContain(API_KEY)
  const file = join(dir, '.xdg/edo/config.json')
  expect((await stat(file)).mode & 0o777).toBe(0o600)
  expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ site: site.site, key: API_KEY })
  expect((await edo(dir, ['status', '--json'])).json.remote).toBe(true) // credentials come from the file now
  expect((await edo(dir, ['login', '--site', 'http://example.com', '--key', API_KEY])).code).toBe(1)
  expect((await edo(dir, ['login'])).code).toBe(2)
})

test('push sends the multipart shape, updates state, and skips unchanged lessons', async () => {
  const dir = await project('demo')
  const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3])
  await writeLesson(dir, 'alpha', {
    'lesson.md': LESSON('html:\n  - file: html/demo.html\n    title: Demo\n', 'See ![p](assets/p.png)\n'),
    'assets/p.png': png,
    'html/demo.html': '<p>hi</p>',
  })
  await writeLesson(dir, 'beta')
  site.seen.length = 0

  const dry = await edo(dir, ['push', '--dry-run', '--json', '--offline'], site.env)
  expect(dry.code).toBe(0)
  expect(dry.json.pushed.map((p: any) => p.slug)).toEqual(['alpha', 'beta'])
  expect(site.seen.some((s) => s.method === 'POST' || s.method === 'PUT')).toBe(false)

  const r = await edo(dir, ['push', '--message', 'first cut', '--json'], site.env)
  expect(r.code).toBe(0)
  expect(r.json.pushed).toHaveLength(2)
  expect(r.json.pushed[0].url).toContain('/p/demo/alpha')
  expect(site.seen.every((s) => s.auth === `Bearer ${API_KEY}`)).toBe(true)
  const put = site.seen.find((s) => s.method === 'PUT')!
  expect(put.path).toBe('/api/v1/projects/demo')
  expect(put.json).toEqual({ title: 'Demo', description: '', language: 'tr' })
  const post = site.seen.find((s) => s.method === 'POST' && s.path.includes('/alpha/'))!
  expect(post.path).toBe('/api/v1/projects/demo/lessons/alpha/versions')
  expect(post.manifest.changeNote).toBe('first cut')
  expect(post.manifest.files.map((f: any) => f.path).sort()).toEqual(['assets/p.png', 'html/demo.html'])
  expect(post.parts!['assets/p.png']).toEqual({ size: png.length, sha256: sha(png), type: 'image/png' })

  const state = JSON.parse(await readFile(join(dir, '.edo/state.json'), 'utf8'))
  expect(state.lessons.alpha).toMatchObject({ contentHash: post.manifest.contentHash, version: 1 })

  site.seen.length = 0
  const again = await edo(dir, ['push', '--json'], site.env)
  expect(again.json.unchanged).toEqual(['alpha', 'beta'])
  expect(site.seen.some((s) => s.method === 'POST')).toBe(false)

  await writeLesson(dir, 'beta', { 'lesson.md': LESSON('', 'Changed text.\n') })
  const st = await edo(dir, ['status', '--json'], site.env)
  expect(st.json.lessons.find((l: any) => l.slug === 'beta')).toMatchObject({ state: 'changed', version: 1, openFeedback: 2 })
  expect(st.json.lessons.find((l: any) => l.slug === 'alpha').state).toBe('up to date')
  const second = await edo(dir, ['push', '--json'], site.env)
  expect(second.json.pushed.map((p: any) => p.slug)).toEqual(['beta'])
  expect(second.json.pushed[0].version).toBe(2)
})

test('push refuses invalid lessons and needs a login', async () => {
  const dir = await project()
  await writeLesson(dir, 'leaky', { 'lesson.md': LESSON('', 'password=hunter2hunter2\n') })
  site.seen.length = 0
  const r = await edo(dir, ['push', '--offline'], site.env)
  expect(r.code).toBe(1)
  expect(r.out).toContain('nothing pushed')
  expect(site.seen.some((s) => s.method === 'PUT' || s.method === 'POST')).toBe(false)
  const noLogin = await edo(dir, ['push'])
  expect(noLogin.code).toBe(1)
  expect(noLogin.err).toContain('edo login')
})

test('status works offline and without a login', async () => {
  const dir = await project()
  await writeLesson(dir, 'one')
  const r = await edo(dir, ['status', '--json'])
  expect(r.code).toBe(0)
  expect(r.json.remote).toBe(false)
  expect(r.json.lessons).toEqual([{ slug: 'one', state: 'local-only', version: null, openFeedback: null, progress: null }])
  expect((await edo(dir, ['status'])).out).toContain('not logged in')
})

test('pull writes one file per lesson with open feedback and removes stale ones', async () => {
  const dir = await project()
  site.feedback.length = 0
  site.feedback.push(
    { id: 'f1', lesson: 'alpha', version: 2, kind: 'confused', quote: 'line one\nline two', comment: 'why?', createdAt: '2026-01-03', resolvedAt: null },
    { id: 'f2', lesson: 'alpha', version: 2, kind: 'note', quote: null, comment: null, createdAt: '2026-01-04', resolvedAt: null },
    { id: 'f3', lesson: '../evil', version: 1, kind: 'note', quote: null, comment: 'x', createdAt: '2026-01-04', resolvedAt: null },
  )
  await Bun.write(join(dir, '.edo/feedback/old.md'), 'stale')
  const r = await edo(dir, ['pull', '--json'], site.env)
  expect(r.code).toBe(0)
  expect(r.json.files).toEqual(['.edo/feedback/alpha.md'])
  expect(r.json.removed).toEqual(['old.md'])
  expect(r.json.skipped).toEqual(['f3'])
  const md = await readFile(join(dir, '.edo/feedback/alpha.md'), 'utf8')
  expect(md).toContain('## f1')
  expect(md).toContain('- kind: confused')
  expect(md).toContain('- lesson version: 2')
  expect(md).toContain('> line one\n> line two')
  expect(md).toContain('Comment: why?')
  expect(site.seen.at(-1)!.path).toBe('/api/v1/projects/demo/feedback?status=open')

  site.feedback.length = 0
  await edo(dir, ['pull'], site.env)
  expect(await Bun.file(join(dir, '.edo/feedback/alpha.md')).exists()).toBe(false)
})

test('feedback resolve posts each id and fails if any fails', async () => {
  const dir = await project()
  const ok = await edo(dir, ['feedback', 'resolve', 'f1', 'f2', '--json'], site.env)
  expect(ok.code).toBe(0)
  expect(site.resolved.slice(-2)).toEqual(['f1', 'f2'])
  const some = await edo(dir, ['feedback', 'resolve', 'f9', 'missing', '--json'], site.env)
  expect(some.code).toBe(1)
  expect(some.json.results.map((r: any) => r.ok)).toEqual([true, false])
  expect((await edo(dir, ['feedback', 'resolve'], site.env)).code).toBe(2)
})

test('an unreachable site is a clear exit-1 message', async () => {
  const dir = await project()
  const r = await edo(dir, ['pull'], { EDO_SITE: 'http://127.0.0.1:1', EDO_API_KEY: API_KEY })
  expect(r.code).toBe(1)
  expect(r.err).toContain('cannot reach')
})

test('--help and unknown commands', async () => {
  const dir = await project()
  expect((await edo(dir, ['--help'])).out).toContain('Usage: edo')
  expect((await edo(dir, ['push', '--help'])).out).toContain('--dry-run')
  expect((await edo(dir, ['frobnicate'])).code).toBe(2)
  const j = await edo(dir, ['frobnicate', '--json'])
  expect(j.json.ok).toBe(false)
})
