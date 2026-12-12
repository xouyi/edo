// Image attachments for the tutor chat: resize and re-encode in the browser before upload. Re-encoding through a canvas
// also drops EXIF and other metadata (location, camera), and keeps requests far below the host's body limit.
export interface Attachment {
  id: string
  /** Object URL of the processed image (thumbnail and viewer). */
  url: string
  blob: Blob
  name: string
}

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MAX_SIDE = 1568
const TARGET_BYTES = 700_000

function canvasBlob(c: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => c.toBlob((b) => resolve(b), type, quality))
}

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close(): void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() }
    } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  await img.decode()
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
}

/** Longest side at most 1568 px, WebP or JPEG under about 700 KB. Throws an Error with a user-facing message. */
export async function processImage(file: File): Promise<Blob> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error('Only PNG, JPEG, WebP and GIF images can be attached.')
  if (file.size > 25_000_000) throw new Error('That image is too large (over 25 MB).')
  let d
  try {
    d = await decode(file)
  } catch {
    throw new Error('That image could not be read.')
  }
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(d.width, d.height))
    const w = Math.max(1, Math.round(d.width * scale))
    const h = Math.max(1, Math.round(d.height * scale))
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')!
    // Transparent PNGs would turn black as JPEG.
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(d.source, 0, 0, w, h)
    let best: Blob | null = null
    for (const type of ['image/webp', 'image/jpeg']) {
      for (const q of [0.85, 0.72, 0.58, 0.45]) {
        const b = await canvasBlob(c, type, q)
        if (!b || b.type !== type) break // the browser cannot encode this type
        best = b
        if (b.size <= TARGET_BYTES) return b
      }
      if (best && best.size <= 1_400_000) return best
    }
    if (best && best.size <= 1_400_000) return best
    throw new Error('That image is still too large after shrinking it.')
  } finally {
    d.close()
  }
}

/** Collects, validates and processes images; keeps at most `max`. */
export function useChatImages(max: Ref<number>) {
  const items = ref<Attachment[]>([])
  const busy = ref(0)
  const problem = ref('')

  async function add(files: File[]) {
    problem.value = ''
    const imgs = files.filter((f) => f.type.startsWith('image/'))
    if (!imgs.length) return
    const room = max.value - items.value.length - busy.value
    if (imgs.length > room) problem.value = `At most ${max.value} images per message.`
    for (const f of imgs.slice(0, Math.max(0, room))) {
      busy.value++
      try {
        const blob = await processImage(f)
        items.value.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, url: URL.createObjectURL(blob), blob, name: f.name || 'image' })
      } catch (e) {
        problem.value = (e as Error).message
      } finally {
        busy.value--
      }
    }
  }

  function remove(id: string) {
    const i = items.value.findIndex((a) => a.id === id)
    if (i < 0) return
    URL.revokeObjectURL(items.value[i]!.url)
    items.value.splice(i, 1)
    problem.value = ''
  }

  /** Hands the attachments over to a sent message (the object URLs stay alive for its thumbnails). */
  function take(): Attachment[] {
    const out = items.value
    items.value = []
    problem.value = ''
    return out
  }

  onBeforeUnmount(() => items.value.forEach((a) => URL.revokeObjectURL(a.url)))
  return { items, busy, problem, add, remove, take }
}
