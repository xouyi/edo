import { afterEach, expect, test } from 'bun:test'
import { checkVideo } from '../src/lib/youtube.ts'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})
const mock = (fn: (url: string) => Response | Promise<Response>) => {
  globalThis.fetch = ((input: any) => Promise.resolve(fn(String(input)))) as typeof fetch
}
const URL_OK = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'

test('200 gives title and channel and calls the oEmbed endpoint', async () => {
  let called = ''
  mock((u) => {
    called = u
    return Response.json({ title: 'T', author_name: 'C' })
  })
  expect(await checkVideo(URL_OK)).toEqual({ url: URL_OK, status: 'ok', title: 'T', channel: 'C' })
  expect(called).toBe(`https://www.youtube.com/oembed?url=${encodeURIComponent(URL_OK)}&format=json`)
})

test.each([400, 401, 403, 404])('%d means the video is missing', async (code) => {
  mock(() => new Response('', { status: code }))
  expect((await checkVideo(URL_OK)).status).toBe('missing')
})

test('5xx and network errors are "unknown", not failures', async () => {
  mock(() => new Response('', { status: 503 }))
  expect((await checkVideo(URL_OK)).status).toBe('unknown')
  globalThis.fetch = (() => Promise.reject(new Error('offline'))) as unknown as typeof fetch
  const r = await checkVideo(URL_OK)
  expect(r.status).toBe('unknown')
})

test('a non-YouTube URL is rejected without a request', async () => {
  mock(() => {
    throw new Error('should not fetch')
  })
  expect((await checkVideo('https://example.com/x')).status).toBe('missing')
})
