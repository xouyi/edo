import { stringify } from 'yaml'
import type { AgentName } from '@edo/format'
import { parse } from '../lib/args.ts'
import { emit } from '../lib/io.ts'
import { loadProject } from '../lib/project.ts'
import { installSkills, loadSkills } from '../lib/skills.ts'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export const usage = `edo update [--json]

Re-installs the skills and the instructions block from the version bundled with this CLI.`

export async function run(argv: string[]): Promise<number> {
  const { values } = parse(argv, {}, { max: 0 })
  const project = await loadProject()
  const bundle = await loadSkills()
  const previous = project.config.skills
  const installed = await installSkills(project, project.config.agents as AgentName[], bundle)
  if (previous !== bundle.manifest.version) {
    await writeFile(join(project.edo, 'config.yaml'), stringify({ ...project.config, skills: bundle.manifest.version }))
  }
  const human = [
    `skills ${previous ? `${previous} -> ` : ''}${bundle.manifest.version}`,
    ...installed.map((i) => `  ${i.agent}: ${i.skillsDir}/, ${i.instructionsFile}`),
  ].join('\n')
  emit(values.json, { ok: true, from: previous ?? null, to: bundle.manifest.version, installed }, human)
  return 0
}
