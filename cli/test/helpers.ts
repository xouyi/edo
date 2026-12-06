import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'

const INDEX = resolve(import.meta.dir, '../src/index.ts')
export const SKILLS = resolve(import.meta.dir, 'fixtures/skills')

export const tmp = (prefix = 'edo-test-') => mkdtemp(join(tmpdir(), prefix))

export interface Run {
  code: number
  out: string
  err: string
  json: any
}

/** Spawns the real CLI. The environment is cleaned so a developer's own config never leaks in. */
export async function edo(cwd: string, args: string[], env: Record<string, string> = {}): Promise<Run> {
  const proc = Bun.spawn(['bun', INDEX, ...args], {
    cwd,
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      PATH: process.env.PATH ?? '',
      HOME: cwd,
      XDG_CONFIG_HOME: join(cwd, '.xdg'),
      EDO_SKILLS_DIR: SKILLS,
      ...env,
    },
  })
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  const code = await proc.exited
  let json: any
  try {
    json = JSON.parse(out)
  } catch {}
  return { code, out, err, json }
}

export const LESSON = (extra = '', body = 'This explains one thing in plain words.\n') => `---
title: "Test lesson"
summary: "A short summary."
minutes: 5
created: 2026-01-01
${extra}---

${body}`

export async function writeLesson(root: string, slug: string, files: Record<string, string | Uint8Array> = {}): Promise<string> {
  const dir = join(root, '.edo/lessons', slug)
  for (const [name, content] of Object.entries({ 'lesson.md': LESSON(), ...files })) {
    await mkdir(join(dir, name, '..'), { recursive: true })
    await writeFile(join(dir, name), content)
  }
  return dir
}

export const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex')

/** Creates an initialised project folder in a new temp dir. */
export async function project(slug = 'demo'): Promise<string> {
  const dir = await tmp()
  const r = await edo(dir, ['init', '--yes', '--slug', slug, '--title', 'Demo'])
  if (r.code !== 0) throw new Error(r.err || r.out)
  return dir
}

export const API_KEY = 'edo_testkey0123456789testkey0123456789'

export interface Seen {
  method: string
  path: string
  auth: string | null
  json?: any
  manifest?: any
  parts?: Record<string, { size: number; sha256: string; type: string }>
}

/** A fake edo site. Checks the Bearer header and the multipart shape of pushes. */
export function fakeSite() {
  const seen: Seen[] = []
  const remote = new Map<string, { version: number; contentHash: string }>()
  const feedback: any[] = []
  const resolved: string[] = []
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(req) {
      const url = new URL(req.url)
      const path = url.pathname
      const entry: Seen = { method: req.method, path: path + url.search, auth: req.headers.get('authorization') }
      if (path === '/oembed') {
        const id = new URL(url.searchParams.get('url') ?? '').searchParams.get('v')
        if (id === 'AAAAAAAAAAA') return Response.json({ title: 'Good video', author_name: 'Good channel' })
        return new Response('x', { status: id === 'BBBBBBBBBBB' ? 404 : 500 })
      }
      seen.push(entry)
      const err = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status })
      if (entry.auth !== `Bearer ${API_KEY}`) return err(401, 'unauthorized', 'bad key')
      const m = path.replace(/^\/api\/v1/, '')
      if (m === '/me') return Response.json({ user: { id: 'u1', email: 'me@example.com' }, key: { name: 'laptop', prefix: 'edo_test' } })
      if (req.method === 'PUT' && m.startsWith('/projects/')) {
        entry.json = await req.json()
        return Response.json({ slug: m.split('/')[2] })
      }
      if (m.endsWith('/lessons') && req.method === 'GET') {
        return Response.json({
          lessons: [...remote].map(([slug, r]) => ({ slug, title: slug, version: r.version, contentHash: r.contentHash, updatedAt: '2026-01-02T00:00:00Z', status: 'unread', openFeedback: 2 })),
        })
      }
      if (m.endsWith('/versions') && req.method === 'POST') {
        const slug = m.split('/')[4]!
        const form = await req.formData()
        entry.manifest = JSON.parse(String(form.get('manifest')))
        entry.parts = {}
        for (const f of entry.manifest.files) {
          const part = form.get(f.path)
          if (!(part instanceof File)) return err(400, 'missing_file', `missing part ${f.path}`)
          const bytes = new Uint8Array(await part.arrayBuffer())
          if (sha(bytes) !== f.sha256 || bytes.length !== f.size) return err(400, 'bad_file', `mismatch ${f.path}`)
          entry.parts[f.path] = { size: bytes.length, sha256: sha(bytes), type: part.type }
        }
        const version = (remote.get(slug)?.version ?? 0) + 1
        remote.set(slug, { version, contentHash: entry.manifest.contentHash })
        return Response.json({ created: true, version, url: `${url.origin}/p/demo/${slug}` })
      }
      if (m.endsWith('/feedback') && req.method === 'GET') return Response.json({ feedback })
      if (m.startsWith('/feedback/') && m.endsWith('/resolve')) {
        const id = m.split('/')[2]!
        if (id === 'missing') return err(404, 'not_found', 'no such feedback')
        resolved.push(id)
        return Response.json({ ok: true })
      }
      return err(404, 'not_found', 'nope')
    },
  })
  const site = `http://127.0.0.1:${server.port}`
  return { site, seen, remote, feedback, resolved, env: { EDO_SITE: site, EDO_API_KEY: API_KEY, EDO_OEMBED_URL: `${site}/oembed` }, stop: () => server.stop(true) }
}
