import type { H3Event } from 'h3'
import { lessonFilePathSchema } from '@edo/format'

/** Streams one file of a lesson version from private Storage, authorised through the user's RLS client. */
export async function sendLessonFile(event: H3Event, kind: 'asset' | 'page') {
  const user = await requireUser(event)
  const { lesson } = await loadLesson(event, user)
  const version = versionNumber.safeParse(getRouterParam(event, 'version'))
  if (!version.success) throw createError({ statusCode: 400, statusMessage: 'invalid version' })
  const path = (getRouterParam(event, 'path') ?? '').replace(/^\/+/, '')

  const parsed = lessonFilePathSchema.safeParse(path)
  const wantedDir = kind === 'asset' ? 'assets/' : 'html/'
  if (!parsed.success || !path.startsWith(wantedDir)) throw createError({ statusCode: 404, statusMessage: 'not found' })

  const { data: row, error } = await user.db.from('lesson_versions').select('files').eq('lesson_id', lesson.id).eq('version', version.data).maybeSingle()
  if (error) throw error
  const file = (row?.files as { path: string; sha256: string; size: number; contentType: string }[] | undefined)?.find((f) => f.path === path)
  if (!file) throw createError({ statusCode: 404, statusMessage: 'not found' })

  const projectSlug = appSlug(event, 'project')
  const objectPath = storagePath(user.id, projectSlug, lesson.slug, file)
  const headers = {
    'Content-Type': file.contentType.startsWith('text/') ? `${file.contentType}; charset=utf-8` : file.contentType,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Accept-Ranges': 'bytes',
    ETag: `"${file.sha256}"`,
    // Content-addressed: the bytes behind this URL never change.
    'Cache-Control': 'private, max-age=31536000, immutable',
    // Even if opened directly, nothing in the file may run with this site's origin.
    'Content-Security-Policy':
      kind === 'page'
        ? "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'"
        : "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'",
    'Content-Disposition': 'inline',
  }
  // The ETag is the sha256 from the row, so a revalidation costs no download.
  if (getRequestHeader(event, 'if-none-match') === `"${file.sha256}"`) {
    setResponseHeaders(event, headers)
    setResponseStatus(event, 304)
    return null
  }

  const { data: blob, error: de } = await user.storage.from(ASSET_BUCKET).download(objectPath)
  if (de || !blob) throw createError({ statusCode: 404, statusMessage: 'not found' })
  setResponseHeaders(event, headers)

  const range = parseRange(getRequestHeader(event, 'range'), blob.size)
  if (range === 'invalid') {
    setResponseHeader(event, 'Content-Range', `bytes */${blob.size}`)
    throw createError({ statusCode: 416, statusMessage: 'Range Not Satisfiable' })
  }
  if (range) {
    setResponseStatus(event, 206)
    setResponseHeaders(event, { 'Content-Range': `bytes ${range.start}-${range.end}/${blob.size}`, 'Content-Length': range.end - range.start + 1 })
    return sendStream(event, blob.slice(range.start, range.end + 1).stream())
  }
  setResponseHeader(event, 'Content-Length', blob.size)
  return sendStream(event, blob.stream())
}
