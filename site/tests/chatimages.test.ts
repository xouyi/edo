import { describe, expect, mock, test } from 'bun:test'
import { LIMITS } from '../server/utils/ai'
import { checkImages, ImageError, imageKeyRe, loadImageData, mediaOfKey, removeImages, sniffImage, storeImages } from '../server/utils/chatimages'

const png = (n = 100) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(n).fill(1)])
const jpg = (n = 100) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(n).fill(2)])
const gif = () => new Uint8Array([...new TextEncoder().encode('GIF89a'), ...new Array(20).fill(0)])
const webp = () => new Uint8Array([...new TextEncoder().encode('RIFF'), 1, 0, 0, 0, ...new TextEncoder().encode('WEBPVP8 '), ...new Array(10).fill(0)])
const text = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')

describe('image validation (magic bytes, not the declared type)', () => {
  test('recognises PNG, JPEG, GIF and WebP', () => {
    expect(sniffImage(png())).toBe('image/png')
    expect(sniffImage(jpg())).toBe('image/jpeg')
    expect(sniffImage(gif())).toBe('image/gif')
    expect(sniffImage(webp())).toBe('image/webp')
  })
  test('rejects everything else: SVG, HTML, PDF, truncated and empty data', () => {
    expect(sniffImage(text)).toBeNull()
    expect(sniffImage(new TextEncoder().encode('<html>............'))).toBeNull()
    expect(sniffImage(new TextEncoder().encode('%PDF-1.7 ............'))).toBeNull()
    expect(sniffImage(new Uint8Array([0x89, 0x50]))).toBeNull()
    expect(sniffImage(new Uint8Array())).toBeNull()
    // RIFF that is not WebP (a WAV file)
    expect(sniffImage(new Uint8Array([...new TextEncoder().encode('RIFF'), 1, 0, 0, 0, ...new TextEncoder().encode('WAVEfmt ')]))).toBeNull()
  })
  test('checkImages returns the real type and enforces count and sizes', () => {
    expect(checkImages([png(), jpg()]).map((i) => i.mediaType)).toEqual(['image/png', 'image/jpeg'])
    const code = (f: () => unknown) => { try { f() } catch (e) { return (e as ImageError).code } }
    expect(code(() => checkImages(Array.from({ length: LIMITS.maxImages + 1 }, () => png())))).toBe('too_many_images')
    expect(code(() => checkImages([png(LIMITS.imageBytes + 1)]))).toBe('image_too_large')
    expect(code(() => checkImages([png(1_400_000), png(1_400_000), png(1_400_000)]))).toBe('image_too_large')
    expect(code(() => checkImages([text]))).toBe('image_invalid')
    expect(code(() => checkImages([png(), text]))).toBe('image_invalid')
  })
})

function fakeStorage() {
  const files = new Map<string, Uint8Array>()
  const from = mock((bucket: string) => ({
    upload: async (path: string, bytes: Uint8Array) => { expect(bucket).toBe('edo-assets'); files.set(path, bytes); return { error: null } },
    remove: async (paths: string[]) => { paths.forEach((p) => files.delete(p)); return { error: null } },
    download: async (path: string) => (files.has(path) ? { data: new Blob([files.get(path)!]), error: null } : { data: null, error: { message: 'x' } }),
  }))
  return { files, storage: { from } }
}

describe('stored under the owner\'s own prefix', () => {
  test('objects go to <user>/chat/<lesson>/<uuid>.<ext>, the extension from the real type', async () => {
    const { files, storage } = fakeStorage()
    const refs = await storeImages(storage, 'U1', 'L1', checkImages([png(), jpg()]))
    expect(refs).toHaveLength(2)
    expect([...files.keys()].every((k) => /^U1\/chat\/L1\/[0-9a-f-]{36}\.(png|jpg)$/.test(k))).toBe(true)
    expect(refs.map((r) => r.mediaType)).toEqual(['image/png', 'image/jpeg'])
    expect(refs.every((r) => imageKeyRe.test(r.key))).toBe(true)
  })
  test('a failed upload removes what was already stored', async () => {
    const { files, storage } = fakeStorage()
    let n = 0
    const from = storage.from
    storage.from = ((b: string) => ({ ...from(b), upload: async (p: string, bytes: Uint8Array) => (++n === 2 ? { error: new Error('quota') } : (files.set(p, bytes), { error: null })) })) as never
    await expect(storeImages(storage, 'U1', 'L1', checkImages([png(), png()]))).rejects.toThrow('quota')
    expect(files.size).toBe(0)
  })
  test('load and remove only accept well-formed keys (no path tricks)', async () => {
    const { files, storage } = fakeStorage()
    const [ref] = await storeImages(storage, 'U1', 'L1', checkImages([png()]))
    expect((await loadImageData(storage, 'U1', 'L1', [ref!, { key: '../../U2/x.png', mediaType: 'image/png', size: 1 }]))).toHaveLength(1)
    await removeImages(storage, 'U1', 'L1', [{ key: '../../U2/x.png' }])
    expect(files.size).toBe(1)
    await removeImages(storage, 'U1', 'L1', [ref!])
    expect(files.size).toBe(0)
    expect(mediaOfKey('3f2c1b0a-1111-4222-8333-444455556666.png')).toBe('image/png')
    expect(mediaOfKey('x.png')).toBeNull()
    expect(mediaOfKey('3f2c1b0a-1111-4222-8333-444455556666.svg')).toBeNull()
  })
  test('another lesson or user prefix does not find the file', async () => {
    const { storage } = fakeStorage()
    const [ref] = await storeImages(storage, 'U1', 'L1', checkImages([png()]))
    expect(await loadImageData(storage, 'U2', 'L1', [ref!])).toHaveLength(0)
    expect(await loadImageData(storage, 'U1', 'L2', [ref!])).toHaveLength(0)
  })
})
