import { loadLesson } from '@edo/format/node'
import type { RemoteLesson } from '@edo/format'
import { parse } from '../lib/args.ts'
import { Api } from '../lib/api.ts'
import { loadCredentials } from '../lib/global.ts'
import { emit } from '../lib/io.ts'
import { lessonDir, listSlugs, loadProject, readState } from '../lib/project.ts'

export const usage = `edo status [--offline] [--json]

Lists lessons as: local-only, changed (since last push), up to date, invalid, or remote-only,
plus the site's version, reading progress and open feedback when you are logged in.`

interface Row {
  slug: string
  state: 'local-only' | 'changed' | 'up to date' | 'invalid' | 'remote-only'
  version: number | null
  openFeedback: number | null
  progress: string | null
}

export async function run(argv: string[]): Promise<number> {
  const { values } = parse(argv, { offline: { type: 'boolean' } }, { max: 0 })
  const project = await loadProject()
  const state = await readState(project)

  let remote: Map<string, RemoteLesson> | null = null
  let remoteNote = values.offline ? 'offline: remote columns skipped' : 'not logged in: remote columns skipped'
  const creds = values.offline ? null : await loadCredentials()
  if (creds) {
    try {
      remote = new Map((await new Api(creds).listLessons(project.config.slug)).map((l) => [l.slug, l]))
    } catch (e) {
      remoteNote = `site unreachable, showing local state only: ${(e as Error).message}`
    }
  }

  const slugs = await listSlugs(project)
  const rows: Row[] = []
  for (const slug of slugs) {
    const { lesson } = await loadLesson(lessonDir(project, slug), slug)
    const known = remote?.get(slug)
    const pushed = known ? known.contentHash : remote ? undefined : state.lessons[slug]?.contentHash
    const st: Row['state'] = !lesson ? 'invalid' : pushed === undefined ? 'local-only' : pushed === lesson.manifest.contentHash ? 'up to date' : 'changed'
    rows.push({
      slug,
      state: st,
      version: known?.version ?? state.lessons[slug]?.version ?? null,
      openFeedback: known?.openFeedback ?? null,
      progress: known?.status ?? null,
    })
  }
  for (const [slug, r] of remote ?? []) {
    if (!slugs.includes(slug)) rows.push({ slug, state: 'remote-only', version: r.version, openFeedback: r.openFeedback, progress: r.status })
  }

  const head = ['LESSON', 'STATE', 'VERSION', ...(remote ? ['FEEDBACK', 'PROGRESS'] : [])]
  const table = [head, ...rows.map((r) => [r.slug, r.state, r.version === null ? '-' : `v${r.version}`, ...(remote ? [String(r.openFeedback ?? '-'), r.progress ?? '-'] : [])])]
  const widths = head.map((_, i) => Math.max(...table.map((row) => (row[i] ?? '').length)))
  const lines = rows.length ? table.map((row) => row.map((c, i) => c.padEnd(widths[i]!)).join('  ').trimEnd()) : ['no lessons yet (edo new <slug>)']
  if (!remote) lines.push('', remoteNote)
  emit(values.json, { ok: true, project: project.config.slug, remote: remote !== null, note: remote ? null : remoteNote, lessons: rows }, lines.join('\n'))
  return 0
}
