import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseProjectConfig } from '@edo/format'
import type { ProjectConfig } from '@edo/format'
import { CliError, UsageError } from './errors.ts'

export interface Project {
  root: string
  edo: string
  config: ProjectConfig
}

export interface LessonState {
  contentHash: string
  version: number
  pushedAt: string
}
export interface State {
  lessons: Record<string, LessonState>
}

/** Finds the nearest folder at or above `cwd` that has `.edo/config.yaml`. */
export async function loadProject(cwd = process.cwd()): Promise<Project> {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    const file = join(dir, '.edo', 'config.yaml')
    const text = await readFile(file, 'utf8').catch(() => null)
    if (text !== null) {
      const parsed = parseProjectConfig(text)
      if (!parsed.ok) {
        throw new CliError(parsed.issues.map((i) => `.edo/config.yaml${i.path ? ':' + i.path : ''} ${i.message}`).join('\n'))
      }
      return { root: dir, edo: join(dir, '.edo'), config: parsed.value }
    }
    if (dirname(dir) === dir) throw new CliError('not an edo project (no .edo/config.yaml here or above); run "edo init"')
  }
}

export const lessonDir = (p: Project, slug: string) => join(p.edo, 'lessons', slug)

export async function listSlugs(p: Project): Promise<string[]> {
  const entries = await readdir(join(p.edo, 'lessons'), { withFileTypes: true }).catch(() => [])
  return entries.filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name).sort()
}

/** The slugs named on the command line, or all of them. */
export async function pickSlugs(p: Project, requested: string[]): Promise<string[]> {
  const all = await listSlugs(p)
  for (const s of requested) if (!all.includes(s)) throw new UsageError(`no lesson "${s}" in .edo/lessons/`)
  return requested.length ? [...new Set(requested)] : all
}

export async function readState(p: Project): Promise<State> {
  try {
    const data = JSON.parse(await readFile(join(p.edo, 'state.json'), 'utf8')) as State
    if (data && typeof data.lessons === 'object' && data.lessons) return data
  } catch {}
  return { lessons: {} }
}

export async function writeState(p: Project, state: State): Promise<void> {
  await mkdir(p.edo, { recursive: true })
  await writeFile(join(p.edo, 'state.json'), JSON.stringify(state, null, 2) + '\n')
}
