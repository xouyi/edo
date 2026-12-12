// Chat images: validation by magic bytes, storage under the owner's own prefix, and loading them back for Claude.
// No Nuxt auto-imports (tests import this file directly).
import { LIMITS } from './ai'
import type { ChatImageRef, ImageData, ImageMedia } from './tutor'

const BUCKET = 'edo-assets'

const EXT: Record<ImageMedia, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }
const MEDIA_OF_EXT: Record<string, ImageMedia> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }

/** The real type of the bytes (the declared type is never trusted), or null when it is not PNG, JPEG, WebP or GIF. */
export function sniffImage(b: Uint8Array): ImageMedia | null {
  if (b.length < 12) return null
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return 'image/gif'
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp'
  return null
}

export class ImageError extends Error {
  constructor(public code: 'too_many_images' | 'image_too_large' | 'image_invalid') {
    super(code)
  }
}

export interface CheckedImage { mediaType: ImageMedia; bytes: Uint8Array }

/** Validates the uploaded files: count, size per file and in total, and the real type. */
export function checkImages(files: Uint8Array[]): CheckedImage[] {
  if (files.length > LIMITS.maxImages) throw new ImageError('too_many_images')
  let total = 0
  return files.map((bytes) => {
    if (bytes.length > LIMITS.imageBytes) throw new ImageError('image_too_large')
    total += bytes.length
    if (total > LIMITS.imagesTotalBytes) throw new ImageError('image_too_large')
    const mediaType = sniffImage(bytes)
    if (!mediaType) throw new ImageError('image_invalid')
    return { mediaType, bytes }
  })
}

export interface Storage { from(bucket: string): any }

const prefix = (userId: string, lessonId: string) => `${userId}/chat/${lessonId}`
export const imageKeyRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/

export function mediaOfKey(key: string): ImageMedia | null {
  const m = imageKeyRe.exec(key)
  return m ? MEDIA_OF_EXT[m[1]!]! : null
}

/** Uploads under <user>/chat/<lesson>/ with the user's own session. On failure, what was uploaded is removed again. */
export async function storeImages(storage: Storage, userId: string, lessonId: string, images: CheckedImage[]): Promise<ChatImageRef[]> {
  const refs: ChatImageRef[] = []
  try {
    for (const img of images) {
      const key = `${crypto.randomUUID()}.${EXT[img.mediaType]}`
      const { error } = await storage.from(BUCKET).upload(`${prefix(userId, lessonId)}/${key}`, img.bytes, { contentType: img.mediaType, upsert: false, cacheControl: '31536000' })
      if (error) throw error
      refs.push({ key, mediaType: img.mediaType, size: img.bytes.length })
    }
  } catch (e) {
    await removeImages(storage, userId, lessonId, refs).catch(() => {})
    throw e
  }
  return refs
}

export async function removeImages(storage: Storage, userId: string, lessonId: string, refs: { key: string }[]): Promise<void> {
  const paths = refs.filter((r) => imageKeyRe.test(r.key)).map((r) => `${prefix(userId, lessonId)}/${r.key}`)
  if (!paths.length) return
  const { error } = await storage.from(BUCKET).remove(paths)
  if (error) throw error
}

export async function downloadImage(storage: Storage, userId: string, lessonId: string, key: string): Promise<Blob | null> {
  if (!imageKeyRe.test(key)) return null
  const { data, error } = await storage.from(BUCKET).download(`${prefix(userId, lessonId)}/${key}`)
  return error || !data ? null : (data as Blob)
}

/** Stored images as base64 for Claude. Missing files are skipped (a deleted object must not break the chat). */
export async function loadImageData(storage: Storage, userId: string, lessonId: string, refs: ChatImageRef[]): Promise<ImageData[]> {
  const out: ImageData[] = []
  for (const r of refs) {
    const blob = await downloadImage(storage, userId, lessonId, r.key)
    if (!blob) continue
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const mediaType = sniffImage(bytes)
    if (mediaType) out.push({ mediaType, data: Buffer.from(bytes).toString('base64') })
  }
  return out
}

export function imageData(img: CheckedImage): ImageData {
  return { mediaType: img.mediaType, data: Buffer.from(img.bytes).toString('base64') }
}
