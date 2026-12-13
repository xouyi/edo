import { lessonManifestSchema, MAX_LESSON_BYTES, type PushLessonResponse } from '@edo/format'

// Multipart envelope overhead on top of the file bytes (manifest, boundaries).
const ENVELOPE_BYTES = 2 * 1024 * 1024

// Vercel Functions reject request bodies over 4.5 MB before our code runs (a platform 413, not an ApiError), unless the
// project opted into the 20 MiB beta (VERCEL_SUPPORT_LARGE_REQUEST_BODY=1). This check only gives a readable message
// if a request slips through close to that size.
const VERCEL_BODY_LIMIT = 4.5 * 1024 * 1024

export default defineApiHandler(async (event, auth): Promise<PushLessonResponse> => {
  const projectSlug = slugParam(event, 'project')
  const lessonSlug = slugParam(event, 'lesson')

  if (!(getRequestHeader(event, 'content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) {
    throw new HttpProblem(400, 'invalid_request', 'expected multipart/form-data')
  }
  // Without a declared size the limits below could not be enforced before the whole body is in memory.
  if (!getRequestHeader(event, 'content-length')) throw new HttpProblem(411, 'length_required', 'Content-Length is required')
  const declared = Number(getRequestHeader(event, 'content-length') ?? 0)
  if (declared > MAX_LESSON_BYTES + ENVELOPE_BYTES) {
    throw new HttpProblem(413, 'lesson_too_large', `request exceeds ${MAX_LESSON_BYTES} bytes`)
  }

  if (process.env.VERCEL && !process.env.VERCEL_SUPPORT_LARGE_REQUEST_BODY && declared > VERCEL_BODY_LIMIT) {
    throw new HttpProblem(413, 'lesson_too_large', 'this deployment accepts at most 4.5 MB per push (Vercel request body limit); shrink the media or self-host the site')
  }

  const project = await ownedProject(auth.userId, projectSlug)

  const parts = (await readMultipartFormData(event).catch(() => undefined)) ?? []
  const received = parts.reduce((n, p) => n + p.data.byteLength, 0)
  if (received > MAX_LESSON_BYTES + ENVELOPE_BYTES) throw new HttpProblem(413, 'lesson_too_large', `request exceeds ${MAX_LESSON_BYTES} bytes`)

  const manifestParts = parts.filter((p) => p.name === 'manifest')
  if (manifestParts.length !== 1) throw new HttpProblem(400, 'invalid_request', 'exactly one "manifest" part is required')
  let json: unknown
  try {
    json = JSON.parse(manifestParts[0]!.data.toString('utf8'))
  } catch {
    throw new HttpProblem(400, 'invalid_manifest', 'manifest is not valid JSON')
  }
  const manifest = parseWith(lessonManifestSchema, json, 'invalid_manifest')

  const files = verifyManifestFiles(
    manifest,
    parts.filter((p) => p.name !== 'manifest').map((p) => ({ name: p.name ?? '', data: p.data })),
  )

  const db = serviceClient()
  const origin = getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin
  const url = `${origin}/projects/${projectSlug}/${lessonSlug}`

  // Identity check: an unchanged lesson stores nothing.
  const { data: lesson, error: le } = await db
    .from('lessons')
    .select('version, current_version_id')
    .eq('user_id', auth.userId)
    .eq('project_id', project.id)
    .eq('slug', lessonSlug)
    .maybeSingle()
  if (le) throw le
  if (lesson?.current_version_id) {
    const { data: latest, error: ve } = await db.from('lesson_versions').select('content_hash').eq('id', lesson.current_version_id).eq('user_id', auth.userId).maybeSingle()
    if (ve) throw ve
    if (latest?.content_hash === manifest.contentHash) return { created: false, version: lesson.version, url }
  }

  // Content-addressed upload, skipping objects that already exist for this lesson.
  if (manifest.files.length) {
    const prefix = `${auth.userId}/${projectSlug}/${lessonSlug}`
    const { data: existing, error: se } = await db.storage.from(ASSET_BUCKET).list(prefix, { limit: 1000 })
    if (se) throw se
    const have = new Set(existing.map((o) => o.name))
    for (const f of manifest.files) {
      const path = storagePath(auth.userId, projectSlug, lessonSlug, f)
      if (have.has(path.slice(prefix.length + 1))) continue
      const { error: ue } = await db.storage.from(ASSET_BUCKET).upload(path, files.get(f.path)!, { contentType: f.contentType, upsert: false })
      if (ue && !/already exists|Duplicate/i.test(ue.message)) throw ue
      have.add(path.slice(prefix.length + 1))
    }
  }

  const { data, error } = await db.rpc('edo_push_version', {
    p_user: auth.userId,
    p_project_slug: projectSlug,
    p_lesson_slug: lessonSlug,
    p_content_hash: manifest.contentHash,
    p_frontmatter: manifest.frontmatter,
    p_body: manifest.body,
    p_quiz: manifest.quiz,
    p_files: manifest.files,
    p_change_note: manifest.changeNote ?? null,
  })
  if (error) {
    if (error.code === 'P0002' || /project_not_found/.test(error.message)) throw new HttpProblem(404, 'project_not_found', `unknown project "${projectSlug}"`)
    throw error
  }
  const row = Array.isArray(data) ? data[0] : data
  return { created: row.out_created, version: row.out_version, url }
})
