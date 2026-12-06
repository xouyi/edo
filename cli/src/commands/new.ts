import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { slugSchema } from '@edo/format'
import { parse } from '../lib/args.ts'
import { CliError, UsageError } from '../lib/errors.ts'
import { emit } from '../lib/io.ts'
import { lessonDir, loadProject } from '../lib/project.ts'

export const usage = `edo new <slug> [--title <t>] [--kind project|research] [--json]

Scaffolds .edo/lessons/<slug>/lesson.md from the template.`

const today = () => new Date().toISOString().slice(0, 10)

export async function run(argv: string[]): Promise<number> {
  const { values, positionals } = parse(argv, { title: { type: 'string' }, kind: { type: 'string' } }, { min: 1, max: 1 })
  const slug = positionals[0]!
  const check = slugSchema.safeParse(slug)
  if (!check.success) throw new UsageError(`slug "${slug}": ${check.error.issues[0]?.message}`)
  if (values.kind && values.kind !== 'project' && values.kind !== 'research') throw new UsageError('--kind must be project or research')
  const project = await loadProject()
  const dir = lessonDir(project, slug)
  const file = join(dir, 'lesson.md')
  if (await Bun.file(file).exists()) throw new CliError(`${file} already exists`)

  const title = (values.title ?? slug.split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ')).replace(/"/g, '\\"')
  await mkdir(join(dir, 'assets'), { recursive: true })
  await writeFile(file, `---
title: "${title}"
summary: "TODO(edo): one or two sentences, what the reader will understand after this lesson."
tags: []
level: intermediate
minutes: 10
kind: ${values.kind ?? 'project'}
videos: []
html: []
sources: []
created: ${today()}
---

## Why this matters

TODO(edo): start with the problem this solves, in plain words.

## How it works

TODO(edo): explain the idea step by step. Use a small example before the real code.

## Recap

- TODO(edo): the one thing to remember.
`)
  emit(values.json, { ok: true, slug, file }, `created ${file}\nEdit it, then run: edo validate ${slug}`)
  return 0
}
