import { parse } from '../lib/args.ts'
import { checkLessons } from '../lib/check.ts'
import { emit, formatIssue } from '../lib/io.ts'
import { loadProject, pickSlugs } from '../lib/project.ts'

export const usage = `edo validate [slug...] [--offline] [--json]

Checks schema, file references, the secret scan and (unless --offline) that every video exists on YouTube.
Exit 1 if any lesson has an issue. An unreachable YouTube is only a warning.`

export async function run(argv: string[]): Promise<number> {
  const { values, positionals } = parse(argv, { offline: { type: 'boolean' } })
  const project = await loadProject()
  const slugs = await pickSlugs(project, positionals)
  const checks = await checkLessons(project, slugs, { offline: values.offline })
  const lessons = checks.map((c) => ({ slug: c.slug, ok: c.issues.length === 0, issues: c.issues, warnings: c.warnings }))
  const ok = lessons.every((l) => l.ok)
  const lines = checks.flatMap((c) => [
    ...c.issues.map((i) => `error: ${formatIssue(c.slug, i)}`),
    ...c.warnings.map((i) => `warning: ${formatIssue(c.slug, i)}`),
  ])
  if (!slugs.length) lines.push('no lessons yet (edo new <slug>)')
  else lines.push(ok ? `${slugs.length} lesson(s) valid${values.offline ? ' (videos not checked: --offline)' : ''}` : `${lessons.filter((l) => !l.ok).length} of ${slugs.length} lesson(s) have issues`)
  emit(values.json, { ok, offline: Boolean(values.offline), lessons }, lines.join('\n'))
  return ok ? 0 : 1
}
