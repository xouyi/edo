import { expect, test } from 'bun:test'
import { LESSON, edo, fakeSite, project, writeLesson } from './helpers.ts'

test('new scaffolds a lesson that fails validation until it is written', async () => {
  const dir = await project()
  expect((await edo(dir, ['new', 'how-it-works'])).code).toBe(0)
  expect((await edo(dir, ['new', 'how-it-works'])).code).toBe(1)
  expect((await edo(dir, ['new', 'Bad Slug'])).code).toBe(2)
  const r = await edo(dir, ['validate', '--offline', '--json'])
  expect(r.code).toBe(1)
  expect(r.json.lessons[0]).toMatchObject({ slug: 'how-it-works', ok: false })
  expect(JSON.stringify(r.json)).toContain('TODO(edo)')
})

test('validate prints every issue as <lesson>/<file>:<path> message', async () => {
  const dir = await project()
  await writeLesson(dir, 'good')
  await writeLesson(dir, 'bad', { 'lesson.md': LESSON('tags: 5\n', 'See ![x](assets/missing.png)\n\npassword=hunter2hunter2\n') })
  const r = await edo(dir, ['validate', '--offline'])
  expect(r.code).toBe(1)
  expect(r.out).toContain('bad/lesson.md:tags ')
  expect(r.out).toContain('bad/lesson.md')
  expect(r.out).not.toContain('good/')
  const secret = await edo(dir, ['validate', 'bad', '--offline', '--json'])
  expect(secret.json.ok).toBe(false)
  expect(secret.json.lessons[0].issues.length).toBeGreaterThan(0)
  expect((await edo(dir, ['validate', 'good', '--offline'])).code).toBe(0)
  expect((await edo(dir, ['validate', 'nope'])).code).toBe(2)
})

test('secret scan fails validate and respects the escape', async () => {
  const dir = await project()
  await writeLesson(dir, 'leaky', { 'lesson.md': LESSON('', 'Text\n\npassword=hunter2hunter2\n') })
  const bad = await edo(dir, ['validate', '--offline'])
  expect(bad.code).toBe(1)
  expect(bad.out).toContain('leaky/lesson.md:L')
  await writeLesson(dir, 'leaky', { 'lesson.md': LESSON('', 'Text\n\npassword=hunter2hunter2 <!-- edo:allow-secret -->\n') })
  expect((await edo(dir, ['validate', '--offline'])).code).toBe(0)
})

test('video check: missing fails, unreachable only warns, --offline skips', async () => {
  const site = fakeSite()
  try {
    const dir = await project()
    const vid = (id: string) => `videos:\n  - url: https://www.youtube.com/watch?v=${id}\n    title: V\n`
    await writeLesson(dir, 'ok', { 'lesson.md': LESSON(vid('AAAAAAAAAAA')) })
    expect((await edo(dir, ['validate', 'ok'], site.env)).code).toBe(0)

    await writeLesson(dir, 'gone', { 'lesson.md': LESSON(vid('BBBBBBBBBBB')) })
    const gone = await edo(dir, ['validate', 'gone'], site.env)
    expect(gone.code).toBe(1)
    expect(gone.out).toContain('gone/lesson.md:videos.0.url')
    expect((await edo(dir, ['validate', 'gone', '--offline'], site.env)).code).toBe(0)

    await writeLesson(dir, 'flaky', { 'lesson.md': LESSON(vid('CCCCCCCCCCC')) })
    const flaky = await edo(dir, ['validate', 'flaky', '--json'], site.env)
    expect(flaky.code).toBe(0)
    expect(flaky.json.lessons[0].warnings[0].message).toContain('not verified')

    const v = await edo(dir, ['video', 'check', 'https://www.youtube.com/watch?v=AAAAAAAAAAA', '--json'], site.env)
    expect(v.json.videos[0]).toMatchObject({ status: 'ok', title: 'Good video', channel: 'Good channel' })
    expect((await edo(dir, ['video', 'check', 'https://www.youtube.com/watch?v=BBBBBBBBBBB'], site.env)).code).toBe(1)
    expect((await edo(dir, ['video', 'check'], site.env)).code).toBe(2)
  } finally {
    site.stop()
  }
})
