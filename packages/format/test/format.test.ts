import { afterAll, describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localReferences, parseLesson, parseQuiz, youtubeId } from '../src/index.ts'
import { loadLesson } from '../src/node.ts'

const LESSON = `---
title: JWT refresh akışı
summary: Access token süresi dolunca ne oluyor.
minutes: 10
created: 2026-12-06
videos:
  - url: https://www.youtube.com/watch?v=dQw4w9WgXcQ
    title: Bir video
html:
  - file: html/demo.html
    title: Demo
---

# Başlık

![şema](assets/flow.png) ve [demo](./html/demo.html)
`

describe('youtubeId', () => {
  test('accepts the common URL shapes', () => {
    for (const u of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    ]) expect(youtubeId(u)).toBe('dQw4w9WgXcQ')
  })
  test('rejects other hosts, http and malformed ids', () => {
    for (const u of ['https://vimeo.com/1', 'http://youtu.be/dQw4w9WgXcQ', 'https://youtu.be/short', 'nope'])
      expect(youtubeId(u)).toBeNull()
  })
})

describe('parseLesson', () => {
  test('parses frontmatter, applies defaults, returns the body', () => {
    const r = parseLesson(LESSON)
    if (!r.ok) throw new Error(JSON.stringify(r.issues))
    expect(r.value.frontmatter.level).toBe('intermediate')
    expect(r.value.frontmatter.kind).toBe('project')
    expect(r.value.body.startsWith('# Başlık')).toBe(true)
    expect(localReferences(r.value.body).sort()).toEqual(['assets/flow.png', 'html/demo.html'])
  })
  test('reports a missing frontmatter block and bad fields', () => {
    expect(parseLesson('# no frontmatter').ok).toBe(false)
    const r = parseLesson(LESSON.replace('minutes: 10', 'minutes: 45'))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.issues[0]?.path).toBe('minutes')
  })
})

describe('parseQuiz', () => {
  test('rejects duplicate ids and out-of-range answers', () => {
    const r = parseQuiz(`questions:
  - { id: q1, type: single, prompt: a, options: [x, y], answer: 2 }
  - { id: q1, type: open, prompt: b, answer: c }
`)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.issues.map((i) => i.message).join('|')).toMatch(/out of range.*duplicate|duplicate.*out of range/)
  })
})

describe('loadLesson', () => {
  const dirs: string[] = []
  afterAll(() => Promise.all(dirs.map((d) => rm(d, { recursive: true, force: true }))))

  async function fixture(withFiles: boolean) {
    const dir = await mkdtemp(join(tmpdir(), 'edo-format-'))
    dirs.push(dir)
    await writeFile(join(dir, 'lesson.md'), LESSON)
    if (withFiles) {
      await mkdir(join(dir, 'assets'))
      await mkdir(join(dir, 'html'))
      await writeFile(join(dir, 'assets/flow.png'), 'png')
      await writeFile(join(dir, 'html/demo.html'), '<p>hi</p>')
    }
    return dir
  }

  test('builds a manifest with a stable hash that changes with content', async () => {
    const dir = await fixture(true)
    const a = await loadLesson(dir, 'jwt-refresh')
    const b = await loadLesson(dir, 'jwt-refresh')
    expect(a.issues).toEqual([])
    expect(a.lesson?.manifest.files.map((f) => f.path).sort()).toEqual(['assets/flow.png', 'html/demo.html'])
    expect(a.lesson?.manifest.contentHash).toBe(b.lesson!.manifest.contentHash)
    await writeFile(join(dir, 'assets/flow.png'), 'changed')
    const c = await loadLesson(dir, 'jwt-refresh')
    expect(c.lesson?.manifest.contentHash).not.toBe(a.lesson!.manifest.contentHash)
  })

  test('reports missing referenced files, bad slugs and disallowed files', async () => {
    const dir = await fixture(false)
    await writeFile(join(dir, 'notes.txt'), 'x')
    const r = await loadLesson(dir, 'Bad_Slug')
    expect(r.lesson).toBeUndefined()
    const text = r.issues.map((i) => i.message).join('\n')
    expect(text).toContain('assets/flow.png')
    expect(text).toContain('html/demo.html')
    expect(text).toContain('Bad_Slug')
    expect(text).toContain('unexpected file')
  })
})
