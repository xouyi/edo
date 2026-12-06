import { basename } from 'node:path'
import { parse } from '../lib/args.ts'
import { Api } from '../lib/api.ts'
import { checkLessons } from '../lib/check.ts'
import { CliError, UsageError } from '../lib/errors.ts'
import { requireCredentials } from '../lib/global.ts'
import { emit, formatIssue } from '../lib/io.ts'
import { loadProject, pickSlugs, readState, writeState } from '../lib/project.ts'

export const usage = `edo push [slug...] [--message <change note>] [--dry-run] [--offline] [--json]

Validates, then uploads every lesson whose content hash differs from the site's.
--dry-run validates and lists what would be uploaded without changing anything on the site.
--offline skips the YouTube check (the secret scan and schema checks still run).`

export async function run(argv: string[]): Promise<number> {
  const { values, positionals } = parse(argv, {
    message: { type: 'string' },
    'dry-run': { type: 'boolean' },
    offline: { type: 'boolean' },
  })
  if (values.message && values.message.length > 300) throw new UsageError('--message is limited to 300 characters')
  const project = await loadProject()
  const slugs = await pickSlugs(project, positionals)
  const api = new Api(await requireCredentials())

  const checks = await checkLessons(project, slugs, { offline: values.offline })
  const bad = checks.filter((c) => c.issues.length)
  if (bad.length) {
    const lines = bad.flatMap((c) => c.issues.map((i) => `error: ${formatIssue(c.slug, i)}`))
    emit(values.json, { ok: false, error: 'validation failed, nothing was pushed', lessons: bad.map((c) => ({ slug: c.slug, issues: c.issues })) }, `${lines.join('\n')}\nnothing pushed: fix the issues above first`)
    return 1
  }
  const warnings = checks.flatMap((c) => c.warnings.map((w) => `warning: ${formatIssue(c.slug, w)}`))

  const dryRun = Boolean(values['dry-run'])
  const { title, description, language, slug: projectSlug } = project.config
  if (!dryRun) await api.upsertProject(projectSlug, { title, description, language })
  const remote = new Map((await api.listLessons(projectSlug)).map((l) => [l.slug, l]))
  const state = await readState(project)

  const pushed: { slug: string; version: number; url: string; created: boolean }[] = []
  const unchanged: string[] = []
  const failed: { slug: string; error: string }[] = []
  for (const { slug, lesson } of checks) {
    if (!lesson) continue
    const known = remote.get(slug)
    if (known?.contentHash === lesson.manifest.contentHash) {
      unchanged.push(slug)
      state.lessons[slug] = { contentHash: known.contentHash, version: known.version, pushedAt: known.updatedAt }
      continue
    }
    if (dryRun) {
      pushed.push({ slug, version: (known?.version ?? 0) + 1, url: '', created: true })
      continue
    }
    try {
      const form = new FormData()
      form.set('manifest', JSON.stringify(values.message ? { ...lesson.manifest, changeNote: values.message } : lesson.manifest))
      for (const f of lesson.manifest.files) {
        const bytes = await Bun.file(lesson.filePaths[f.path]!).arrayBuffer()
        form.append(f.path, new Blob([bytes], { type: f.contentType }), basename(f.path))
      }
      const res = await api.pushLesson(projectSlug, slug, form)
      state.lessons[slug] = { contentHash: lesson.manifest.contentHash, version: res.version, pushedAt: new Date().toISOString() }
      await writeState(project, state) // keep progress if a later lesson fails
      pushed.push({ slug, version: res.version, url: res.url, created: res.created })
    } catch (e) {
      failed.push({ slug, error: e instanceof CliError ? e.message : String(e) })
    }
  }
  if (!dryRun) await writeState(project, state)

  const lines = [
    ...warnings,
    ...pushed.map((p) => (dryRun ? `would push ${p.slug}` : `pushed ${p.slug} as version ${p.version}${p.created ? '' : ' (site already had this content)'}\n  ${p.url}`)),
    ...unchanged.map((s) => `up to date ${s}`),
    ...failed.map((f) => `FAILED ${f.slug}: ${f.error}`),
  ]
  if (!slugs.length) lines.push('no lessons to push (edo new <slug>)')
  emit(values.json, { ok: failed.length === 0, dryRun, project: projectSlug, pushed, unchanged, failed, warnings }, lines.join('\n'))
  return failed.length ? 1 : 0
}
