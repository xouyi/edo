import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { z } from 'zod'
import { CliError } from './errors.ts'
import type { Project } from './project.ts'

const relPath = z
  .string()
  .min(1)
  .refine((p) => !p.startsWith('/') && !p.split(/[\\/]/).includes('..'), 'must be a relative path without ".."')

export const manifestSchema = z.object({
  version: z.string().min(1),
  skills: z.array(relPath).min(1),
  instructions: relPath,
  agents: z.record(z.object({ skillsDir: relPath.nullable(), instructionsFile: relPath })),
})
export type SkillsManifest = z.infer<typeof manifestSchema>

export interface SkillsBundle {
  dir: string
  manifest: SkillsManifest
}

const cliDir = resolve(import.meta.dir, '..', '..')

/** EDO_SKILLS_DIR, then <cli>/skills (published build), then <repo>/skills. */
export async function loadSkills(): Promise<SkillsBundle> {
  const env = process.env.EDO_SKILLS_DIR
  const candidates = env ? [resolve(env)] : [join(cliDir, 'skills'), join(cliDir, '..', 'skills')]
  for (const dir of candidates) {
    const text = await readFile(join(dir, 'manifest.json'), 'utf8').catch(() => null)
    if (text === null) continue
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch (e) {
      throw new CliError(`${dir}/manifest.json is not valid JSON: ${(e as Error).message}`)
    }
    const parsed = manifestSchema.safeParse(data)
    if (!parsed.success) {
      const why = parsed.error.issues.map((i) => `  ${i.path.join('.')} ${i.message}`).join('\n')
      throw new CliError(`${dir}/manifest.json is malformed:\n${why}`)
    }
    return { dir, manifest: parsed.data }
  }
  throw new CliError(`cannot find the skills bundle (looked for manifest.json in: ${candidates.join(', ')})`)
}

const START = '<!-- edo:start -->'
const END = '<!-- edo:end -->'

/** Puts `body` between the edo markers, leaving everything outside them untouched. */
export function patchBlock(text: string | null, body: string, file = 'instructions file'): string {
  const block = `${START}\n${body.trim()}\n${END}`
  if (!text?.trim()) return block + '\n'
  const s = text.indexOf(START)
  const e = text.indexOf(END)
  if (s === -1 && e === -1) return text.replace(/\s*$/, '') + '\n\n' + block + '\n'
  if (s === -1 || e < s) throw new CliError(`${file} has unbalanced edo markers; fix or remove them by hand`)
  return text.slice(0, s) + block + text.slice(e + END.length)
}

export interface Installed {
  agent: string
  skillsDir: string
  instructionsFile: string
}

/** Copies the skills and patches the instruction files for each agent. Safe to repeat. */
export async function installSkills(p: Project, agents: string[], bundle: SkillsBundle): Promise<Installed[]> {
  const { manifest } = bundle
  for (const a of agents) if (!manifest.agents[a]) throw new CliError(`the skills manifest has no entry for agent "${a}"`)
  const instructions = await readFile(join(bundle.dir, manifest.instructions), 'utf8').catch(() => {
    throw new CliError(`${bundle.dir}: instructions file "${manifest.instructions}" not found`)
  })
  for (const s of manifest.skills) {
    if (!(await readdir(join(bundle.dir, s)).catch(() => null))) throw new CliError(`${bundle.dir}: skill folder "${s}" not found`)
  }

  const installed: Installed[] = []
  const notes = new Map<string, string[]>() // instructions file -> extra lines
  for (const agent of agents) {
    const cfg = manifest.agents[agent]!
    const skillsDir = cfg.skillsDir ?? '.edo/skills'
    for (const s of manifest.skills) {
      const dest = join(p.root, skillsDir, s)
      await rm(dest, { recursive: true, force: true })
      await mkdir(dirname(dest), { recursive: true })
      await cp(join(bundle.dir, s), dest, { recursive: true })
    }
    const lines = notes.get(cfg.instructionsFile) ?? []
    if (cfg.skillsDir === null) lines.push(`Skill files for ${agent} are in \`.edo/skills/\`: read the matching \`SKILL.md\` before writing lessons.`)
    notes.set(cfg.instructionsFile, lines)
    installed.push({ agent, skillsDir, instructionsFile: cfg.instructionsFile })
  }
  for (const [file, lines] of notes) {
    const path = join(p.root, file)
    const existing = await readFile(path, 'utf8').catch(() => null)
    const body = [instructions.trim(), ...lines].join('\n\n')
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, patchBlock(existing, body, file))
  }
  return installed
}
