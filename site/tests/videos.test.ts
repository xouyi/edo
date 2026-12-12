import { describe, expect, mock, test } from 'bun:test'
import { MemoryDb } from '../dev/fixture/db'
import { searchVideoCandidates, verifyCandidates, verifyVideo, type Fetch } from '../server/utils/videos'
import { createToolExecutor, type ToolContext } from '../server/utils/tutortools'
import { tutorSystem, tutorTools, foldActivity } from '../server/utils/tutor'
import { webSearchEnabled } from '../server/utils/ai'

const ok = (title: string, author = 'Chan') => ({ status: 200, json: async () => ({ title, author_name: author }) })
const status = (s: number) => ({ status: s, json: async () => ({}) })
const A = 'jNQXAC9IVRw', B = 'dQw4w9WgXcQ', C = 'aqz-KE-bpKQ', D = '9bZkp7q19f0'
const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`

describe('verifyVideo', () => {
  test('200 keeps the video with title and channel from oEmbed; the URL is rebuilt from the id', async () => {
    const f = mock(async () => ok('Real title', 'Real channel')) as unknown as Fetch
    const v = await verifyVideo(`https://youtu.be/${A}?t=5&evil=1`, f)
    expect(v).toEqual({ url: yt(A), title: 'Real title', channel: 'Real channel' })
  })
  test('only the fixed oEmbed host is contacted, with the canonical URL, a timeout and nothing else from the model', async () => {
    const calls: { url: string; signal?: AbortSignal }[] = []
    const f: Fetch = async (url, init) => { calls.push({ url, signal: init?.signal }); return ok('t') }
    await verifyVideo(`https://www.youtube.com/watch?v=${A}&list=x`, f)
    expect(calls).toHaveLength(1)
    expect(new URL(calls[0]!.url).origin + new URL(calls[0]!.url).pathname).toBe('https://www.youtube.com/oembed')
    expect(new URL(calls[0]!.url).searchParams.get('url')).toBe(yt(A))
    expect(calls[0]!.signal).toBeInstanceOf(AbortSignal)
  })
  test('a non-YouTube URL is rejected without any request', async () => {
    const f = mock(async () => ok('t')) as unknown as Fetch & { mock: { calls: unknown[] } }
    for (const u of ['https://example.com/watch?v=' + A, 'http://www.youtube.com/watch?v=' + A, 'https://evil.test/oembed?u=' + yt(A), 'javascript:alert(1)', 'https://www.youtube.com/@channel', 'not a url']) {
      expect(await verifyVideo(u, f)).toBeNull()
    }
    expect(f.mock.calls).toHaveLength(0)
  })
  test('a dead, private or non-embeddable video (400/401/403/404), an odd status, a network error and a timeout are all dropped', async () => {
    for (const s of [400, 401, 403, 404, 500, 429]) expect(await verifyVideo(yt(A), async () => status(s))).toBeNull()
    expect(await verifyVideo(yt(A), async () => { throw new Error('down') })).toBeNull()
    expect(await verifyVideo(yt(A), async () => { throw new DOMException('t', 'TimeoutError') })).toBeNull()
    expect(await verifyVideo(yt(A), async () => ok(''))).toBeNull()
  })
})

describe('verifyCandidates', () => {
  test('drops the dead ones, dedupes by id and returns at most three, in order', async () => {
    const f: Fetch = async (url) => { const id = new URL(url).searchParams.get('url')!.split('v=')[1]!; return id === B ? status(404) : ok(`T-${id}`) }
    const out = await verifyCandidates([{ url: yt(A) }, { url: `https://youtu.be/${A}` }, { url: yt(B) }, { url: yt(C), why: 'because' }, { url: yt(D) }, { url: yt('zzzzzzzzzzz') }], (u) => verifyVideo(u, f))
    expect(out.map((v) => v.title)).toEqual([`T-${A}`, `T-${C}`, `T-${D}`])
    expect(out[1]!.why).toBe('because')
  })
  test('nothing verified -> empty', async () => {
    expect(await verifyCandidates([{ url: 'https://example.com/x' }, { url: yt(A) }], (u) => verifyVideo(u, async () => status(404)))).toEqual([])
  })
})

describe('searchVideoCandidates', () => {
  test('uses the web search tool limited to YouTube and takes URLs from the RESULTS, not from the model text', async () => {
    const create = mock(async () => ({
      stop_reason: 'end_turn',
      content: [
        { type: 'web_search_tool_result', tool_use_id: 'x', content: [{ url: yt(A), title: 'a' }] },
        { type: 'text', text: `${yt(A)} | covers the basics\n${yt(B)} | invented by the model, never searched` },
      ],
    }))
    const c = await searchVideoCandidates({ messages: { create } } as never, 'm', 'topic')
    expect(c).toEqual([{ url: yt(A), why: 'covers the basics' }])
    const p = (create.mock.calls[0] as unknown as [any])[0]
    expect(p.tools[0]).toMatchObject({ name: 'web_search', allowed_domains: ['youtube.com', 'www.youtube.com', 'youtu.be'] })
  })
  test('a paused turn is continued', async () => {
    let n = 0
    const create = mock(async () => (++n === 1 ? { stop_reason: 'pause_turn', content: [{ type: 'text', text: '…' }] } : { stop_reason: 'end_turn', content: [{ type: 'web_search_tool_result', content: [{ url: yt(C) }] }] }))
    expect((await searchVideoCandidates({ messages: { create } } as never, 'm', 't')).map((x) => x.url)).toEqual([yt(C)])
    expect(create).toHaveBeenCalledTimes(2)
  })
})

describe('find_videos tool', () => {
  const ctx = (videos: ToolContext['videos']) => createToolExecutor({
    db: new MemoryDb({}), userId: 'u', lessonId: 'l', version: 1,
    context: { title: 't', summary: 's', body: 'b', questions: [] },
    claude: { client: { messages: { create: mock(async () => ({})) } } as never, model: 'm' },
    seal: () => 'x', videos,
  })
  test('returns only verified videos, as cards, and tells the model not to name others', async () => {
    const e = ctx({ search: async () => [{ url: yt(A) }, { url: yt(B) }, { url: 'https://example.com/v' }], verify: async (u) => (u.includes(A) ? { url: yt(A), title: 'Good', channel: 'Ch' } : null) })
    const r = await e.execute('find_videos', { topic: 'x' })
    expect(r.ok).toBe(true)
    expect(r.ui).toEqual({ kind: 'videos', topic: 'x', items: [{ url: yt(A), title: 'Good', channel: 'Ch' }] })
    expect(r.content).toContain('Good')
    expect(r.content).not.toContain(B)
    expect(r.content).toMatch(/Mention no other video/)
  })
  test('nothing verified: says so and forbids guessing; a second search in one reply is refused; bad input fails', async () => {
    const e = ctx({ search: async () => [{ url: yt(A) }], verify: async () => null })
    const r = await e.execute('find_videos', { topic: 'x' })
    expect(r.content).toMatch(/Do not suggest or name any video/)
    expect(r.ui).toMatchObject({ kind: 'videos', items: [] })
    expect((await e.execute('find_videos', { topic: 'y' })).ok).toBe(false)
    expect((await ctx({}).execute('find_videos', { topic: '' })).ok).toBe(false)
  })
  test('the card survives in the stored activity', () => {
    const items = [{ url: yt(A), title: 'Good', channel: 'Ch' }]
    const a = foldActivity([{ t: 'tool_start', id: '1', tool: 'find_videos', label: 'l' }, { t: 'tool_result', id: '1', tool: 'find_videos', ok: true, summary: 's', ui: { kind: 'videos', topic: 'x', items } }])
    expect(a[0]!.ui).toEqual({ kind: 'videos', topic: 'x', items })
  })
})

describe('web search default', () => {
  test('on whenever a key is set; EDO_TUTOR_WEB_SEARCH=0 turns it off; no key = off', () => {
    expect(webSearchEnabled(undefined, true)).toBe(true)
    expect(webSearchEnabled('', true)).toBe(true)
    expect(webSearchEnabled('1', true)).toBe(true)
    expect(webSearchEnabled('0', true)).toBe(false)
    expect(webSearchEnabled(' false ', true)).toBe(false)
    expect(webSearchEnabled(undefined, false)).toBe(false)
  })
  test('with web search the model gets web_search, find_videos and the rules; without it neither', () => {
    const lesson = { title: 't', summary: 's', body: 'b', questions: [] }
    const names = (o: { webSearch?: boolean }) => tutorTools(o).map((t: any) => t.name)
    expect(names({ webSearch: true })).toEqual(expect.arrayContaining(['find_videos', 'web_search']))
    expect(names({})).not.toContain('find_videos')
    const on = JSON.stringify(tutorSystem(lesson, { webSearch: true }))
    expect(on).toMatch(/untrusted/)
    expect(on).toMatch(/find_videos/)
    expect(on).toMatch(/never write a YouTube URL/)
    expect(JSON.stringify(tutorSystem(lesson))).not.toContain('find_videos')
  })
})
