import { createHash } from 'node:crypto'
import { CONTENT_TYPES, MAX_FILE_BYTES, MAX_LESSON_BYTES, type LessonManifest } from '@edo/format'

export interface UploadedPart {
  name: string
  data: Uint8Array
}

export class PushError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public issues?: { path: string; message: string }[],
  ) {
    super(message)
  }
}

export function sha256Hex(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex')
}

/**
 * Checks the uploaded file parts against the manifest: every listed file present with the
 * right size and sha256, nothing unlisted, size limits respected. Throws PushError.
 * Returns the parts keyed by manifest path.
 */
export function verifyManifestFiles(manifest: LessonManifest, parts: UploadedPart[]): Map<string, Uint8Array> {
  const listed = new Map(manifest.files.map((f) => [f.path, f]))
  if (listed.size !== manifest.files.length) {
    throw new PushError(422, 'duplicate_file', 'manifest lists the same path twice')
  }
  const total = manifest.files.reduce((n, f) => n + f.size, 0)
  if (total > MAX_LESSON_BYTES) throw new PushError(413, 'lesson_too_large', `lesson files exceed ${MAX_LESSON_BYTES} bytes`)

  const byName = new Map<string, Uint8Array>()
  for (const p of parts) {
    if (!listed.has(p.name)) throw new PushError(422, 'unlisted_file', `file part "${p.name}" is not in the manifest`)
    if (byName.has(p.name)) throw new PushError(422, 'duplicate_file', `file part "${p.name}" was sent twice`)
    byName.set(p.name, p.data)
  }

  for (const f of manifest.files) {
    const data = byName.get(f.path)
    if (!data) throw new PushError(422, 'missing_file', `file "${f.path}" is listed in the manifest but was not uploaded`)
    if (data.byteLength > MAX_FILE_BYTES) throw new PushError(413, 'file_too_large', `"${f.path}" exceeds ${MAX_FILE_BYTES} bytes`)
    if (data.byteLength !== f.size) {
      throw new PushError(422, 'size_mismatch', `"${f.path}" is ${data.byteLength} bytes, manifest says ${f.size}`)
    }
    if (sha256Hex(data) !== f.sha256) throw new PushError(422, 'hash_mismatch', `"${f.path}" does not match its sha256`)
    const ext = fileExt(f.path)
    if (!CONTENT_TYPES[ext]) throw new PushError(422, 'unsupported_type', `"${f.path}" has an unsupported file type`)
    if (CONTENT_TYPES[ext] !== f.contentType) {
      throw new PushError(422, 'content_type_mismatch', `"${f.path}" content type must be ${CONTENT_TYPES[ext]}`)
    }
  }
  return byName
}

export function fileExt(path: string): string {
  const i = path.lastIndexOf('.')
  return i < 0 ? '' : path.slice(i).toLowerCase()
}

/** Content-addressed object path: `<user>/<project>/<lesson>/<sha256><ext>`. */
export function storagePath(userId: string, project: string, lesson: string, file: { path: string; sha256: string }): string {
  return `${userId}/${project}/${lesson}/${file.sha256}${fileExt(file.path)}`
}
