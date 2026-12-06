import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { stringify } from 'yaml'
import { AGENTS, parseProjectConfig, projectConfigSchema } from '@edo/format'
import type { AgentName, ProjectConfig } from '@edo/format'
import { parse } from '../lib/args.ts'
import { CliError, UsageError } from '../lib/errors.ts'
import { ask, emit, isTTY } from '../lib/io.ts'
import { installSkills, loadSkills } from '../lib/skills.ts'
import { writeState } from '../lib/project.ts'

export const usage = `edo init [--title <t>] [--slug <s>] [--language <l>] [--agents claude,codex,antigravity] [--yes] [--json]

Creates .edo/ in the current folder and installs the skills for the chosen agents.
Safe to run again: existing files are kept, only the edo block of instruction files is rewritten.`

export const kebab = (s: string): string =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '') || 'project'

const titleCase = (s: string) => kebab(s).split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ')

async function createIfMissing(path: string, content: string): Promise<boolean> {
  if (await Bun.file(path).exists()) return false
  await mkdir(join(path, '..'), { recursive: true })
  await writeFile(path, content)
  return true
}

export async function run(argv: string[]): Promise<number> {
  const { values } = parse(argv, {
    title: { type: 'string' },
    slug: { type: 'string' },
    language: { type: 'string' },
    agents: { type: 'string' },
    yes: { type: 'boolean' },
  }, { max: 0 })
  const root = process.cwd()
  const edo = join(root, '.edo')
  const configFile = join(edo, 'config.yaml')

  let existing: ProjectConfig | null = null
  const text = await readFile(configFile, 'utf8').catch(() => null)
  if (text !== null) {
    const parsed = parseProjectConfig(text)
    if (!parsed.ok) throw new CliError(`.edo/config.yaml is invalid: ${parsed.issues.map((i) => `${i.path} ${i.message}`).join('; ')}`)
    existing = parsed.value
  }

  const folder = basename(root)
  let { title, slug, language, agents: agentsFlag } = values
  if (isTTY() && !values.yes && !existing) {
    title ??= await ask('Project title?', titleCase(folder))
    slug ??= await ask('Project slug?', kebab(folder))
    language ??= await ask('Lesson language?', 'tr')
    agentsFlag ??= await ask(`Agents (${AGENTS.join(',')})?`, 'claude')
  }
  const agents = agentsFlag ? agentsFlag.split(',').map((a) => a.trim()).filter(Boolean) : undefined
  for (const a of agents ?? []) if (!(AGENTS as readonly string[]).includes(a)) throw new UsageError(`unknown agent "${a}" (choose from ${AGENTS.join(', ')})`)

  const bundle = await loadSkills()
  const built = projectConfigSchema.safeParse({
    ...existing,
    title: title ?? existing?.title ?? titleCase(folder),
    slug: slug ?? existing?.slug ?? kebab(folder),
    language: language ?? existing?.language ?? 'tr',
    agents: agents ?? existing?.agents ?? ['claude'],
    skills: bundle.manifest.version,
  })
  if (!built.success) throw new UsageError(built.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; '))
  const config = built.data

  const created: string[] = []
  await mkdir(join(edo, 'lessons'), { recursive: true })
  if (JSON.stringify(existing) !== JSON.stringify(config)) {
    await writeFile(configFile, stringify(config))
    if (!existing) created.push('.edo/config.yaml')
  }
  const files: [string, string][] = [
    ['.edo/backlog.md', '# Lesson backlog\n\nThings worth a lesson, noted while working. One bullet each: what, and why it was not clear.\n\n'],
    ['.edo/lessons/.gitkeep', ''],
  ]
  for (const [rel, content] of files) if (await createIfMissing(join(root, rel), content)) created.push(rel)
  if (!(await Bun.file(join(edo, 'state.json')).exists())) {
    await writeState({ root, edo, config }, { lessons: {} })
    created.push('.edo/state.json')
  }

  const installed = await installSkills({ root, edo, config }, config.agents as AgentName[], bundle)
  const human = [
    `edo project "${config.title}" (${config.slug}, ${config.language}) ready in ${root}`,
    ...created.map((c) => `  created ${c}`),
    ...installed.map((i) => `  ${i.agent}: skills in ${i.skillsDir}/, instructions in ${i.instructionsFile}`),
    'Next: edo login, then ask your agent for a lesson.',
  ].join('\n')
  emit(values.json, { ok: true, root, config, created, installed, skillsVersion: bundle.manifest.version }, human)
  return 0
}
