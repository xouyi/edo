import type { ActivityEntry } from '~~/server/utils/tutor'
import type { Attachment } from './useChatImages'

export interface ChatImage { key: string; mediaType: string; size: number }
export type LiveActivity = ActivityEntry & { running?: boolean }

export interface ChatMsg {
  id: string
  role: 'user' | 'assistant'
  content: string
  quotes: string[]
  images: ChatImage[]
  /** Object URLs of images just sent from this browser (shown until the stored copy is needed). */
  localImages?: string[]
  activity: LiveActivity[]
  state?: 'streaming' | 'stopped' | 'error'
  /** Set after "Send this to my agent". */
  agentNote?: { id: string; undone?: boolean }
}

export interface ChatFailure { code: string; message: string; hint?: string; canRetry: boolean }

export interface Draft { text: string; quotes: string[]; images: Attachment[] }

type Wire =
  | { t: 'start'; userMessageId?: string; images?: ChatImage[] }
  | { t: 'delta'; text: string }
  | { t: 'tool_start'; id: string; tool: string; label: string }
  | { t: 'tool_result'; id: string; tool: string; ok: boolean; summary: string; ui?: ActivityEntry['ui']; sources?: ActivityEntry['sources'] }
  | { t: 'done'; messageId?: string }
  | { t: 'error'; code: string }

class StreamError extends Error {
  constructor(public code: string, public retryAfterSec?: number, public sawStream = false) {
    super(code)
  }
}

/** What went wrong and what to do about it, in plain words. */
export function describeFailure(e: unknown): ChatFailure {
  const code = e instanceof StreamError ? e.code : ((e as { data?: { data?: { code?: string } } })?.data?.data?.code ?? 'network')
  const wait = e instanceof StreamError ? e.retryAfterSec : (e as { data?: { data?: { retryAfterSec?: number } } })?.data?.data?.retryAfterSec
  switch (code) {
    case 'ai_not_configured': return { code, message: 'The tutor is switched off.', hint: 'Add your Claude API key in Settings to turn it on.', canRetry: false }
    case 'rate_limited': return { code, message: 'You are asking faster than the tutor allows.', hint: `Try again ${wait ? `in ${wait} seconds` : 'in a minute'}.`, canRetry: true }
    case 'ai_refused': return { code, message: 'The model declined to answer this.', hint: 'Rephrase the question, or ask about a different part of the lesson.', canRetry: true }
    case 'image_too_large': return { code, message: 'The images are too large to send.', hint: 'Remove one, or attach smaller screenshots.', canRetry: false }
    case 'image_invalid': return { code, message: 'One of the files is not a usable image.', hint: 'Use PNG, JPEG, WebP or GIF.', canRetry: false }
    case 'too_many_images': return { code, message: 'Too many images.', hint: 'Attach at most four per message.', canRetry: false }
    case 'image_store_failed': return { code, message: 'The image could not be stored.', hint: 'Check your connection and send it again.', canRetry: true }
    case 'ai_failed': return { code, message: 'The tutor could not answer just now.', hint: 'Nothing is lost. Try again in a moment.', canRetry: true }
    default: return { code: 'network', message: 'Could not reach the server.', hint: 'Check your connection, then try again.', canRetry: true }
  }
}

export function useChat(project: () => string, lesson: () => string) {
  const base = computed(() => `/api/app/lesson/${project()}/${lesson()}/chat`)
  const messages = ref<ChatMsg[]>([])
  const sending = ref(false)
  const failure = ref<ChatFailure | null>(null)
  let abort: AbortController | null = null

  function setHistory(rows: Omit<ChatMsg, 'activity'>[] & { activity?: LiveActivity[] }[]) {
    messages.value = (rows as ChatMsg[]).map((m) => ({ ...m, quotes: m.quotes ?? [], images: m.images ?? [], activity: m.activity ?? [] }))
  }

  async function post(body: BodyInit, json: boolean, live: ChatMsg, user: ChatMsg | null) {
    abort = new AbortController()
    const res = await fetch(base.value, { method: 'POST', headers: json ? { 'Content-Type': 'application/json' } : undefined, body, signal: abort.signal })
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        await navigateTo(res.status === 403 ? '/login?denied=1' : '/login', { replace: true })
        throw new StreamError('auth')
      }
      const b = (await res.json().catch(() => ({}))) as { data?: { code?: string; retryAfterSec?: number } }
      throw new StreamError(b.data?.code ?? (res.status === 413 ? 'image_too_large' : 'ai_failed'), b.data?.retryAfterSec)
    }
    const reader = res.body!.getReader()
    const dec = new TextDecoder()
    let buf = ''
    let done = false
    const act = (id: string) => live.activity.find((a) => a.id === id)
    for (;;) {
      const { value, done: eof } = await reader.read()
      if (eof) break
      buf += dec.decode(value, { stream: true })
      let nl: number
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl)
        buf = buf.slice(nl + 1)
        if (!line) continue
        const ev = JSON.parse(line) as Wire
        if (ev.t === 'start') {
          if (user && ev.userMessageId) user.id = ev.userMessageId
          if (user && ev.images) user.images = ev.images
        } else if (ev.t === 'delta') live.content += ev.text
        else if (ev.t === 'tool_start') {
          const cur = act(ev.id)
          if (cur) { cur.label = ev.label; cur.running = true } else live.activity.push({ id: ev.id, tool: ev.tool, label: ev.label, running: true })
        } else if (ev.t === 'tool_result') {
          let cur = act(ev.id)
          if (!cur) { live.activity.push({ id: ev.id, tool: ev.tool, label: ev.tool }); cur = act(ev.id)! }
          Object.assign(cur, { running: false, ok: ev.ok, summary: ev.summary, ui: ev.ui, sources: ev.sources })
        } else if (ev.t === 'done') {
          done = true
          if (ev.messageId) live.id = ev.messageId
        } else throw new StreamError(ev.code, undefined, true)
      }
    }
    if (!done) throw new StreamError('network', undefined, true)
  }

  function finishLive(live: ChatMsg, state?: ChatMsg['state']) {
    live.state = state
    for (const a of live.activity) a.running = false
    // An empty failed answer is not worth showing.
    if (!live.content && !live.activity.length) messages.value = messages.value.filter((m) => m !== live)
  }

  /** Sends a message. On a failure before anything was saved the draft is handed back through `restore`. */
  async function send(draft: Draft, restore: (d: Draft) => void) {
    if (sending.value) return
    sending.value = true
    failure.value = null
    const user: ChatMsg = reactive({ id: `tmp-${Date.now()}`, role: 'user', content: draft.text, quotes: draft.quotes, images: [], localImages: draft.images.map((i) => i.url), activity: [] })
    const live: ChatMsg = reactive({ id: `live-${Date.now()}`, role: 'assistant', content: '', quotes: [], images: [], activity: [], state: 'streaming' })
    messages.value.push(user, live)
    try {
      if (draft.images.length) {
        const fd = new FormData()
        fd.append('payload', JSON.stringify({ message: draft.text, quotes: draft.quotes }))
        draft.images.forEach((a, i) => fd.append('image', a.blob, `image-${i}.${a.blob.type === 'image/webp' ? 'webp' : 'jpg'}`))
        await post(fd, false, live, user)
      } else await post(JSON.stringify({ message: draft.text, quotes: draft.quotes }), true, live, user)
      finishLive(live)
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') finishLive(live, 'stopped')
      else {
        const f = describeFailure(e)
        failure.value = f
        const saved = !user.id.startsWith('tmp-')
        if (!saved) {
          // Nothing reached the database: put the message back in the composer instead of losing it.
          messages.value = messages.value.filter((m) => m !== user && m !== live)
          restore(draft)
        } else finishLive(live, 'error')
      }
    } finally {
      sending.value = false
      abort = null
    }
  }

  /** Answers the last question again; the old answer is deleted on the server. */
  async function retry() {
    if (sending.value) return
    const lastUser = [...messages.value].reverse().find((m) => m.role === 'user')
    if (!lastUser) return
    sending.value = true
    failure.value = null
    const at = messages.value.indexOf(lastUser)
    messages.value = messages.value.slice(0, at + 1)
    const live: ChatMsg = reactive({ id: `live-${Date.now()}`, role: 'assistant', content: '', quotes: [], images: [], activity: [], state: 'streaming' })
    messages.value.push(live)
    try {
      await post(JSON.stringify({ regenerate: true }), true, live, null)
      finishLive(live)
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') finishLive(live, 'stopped')
      else {
        failure.value = describeFailure(e)
        finishLive(live, 'error')
      }
    } finally {
      sending.value = false
      abort = null
    }
  }

  function stop() {
    abort?.abort()
  }

  async function clear() {
    await api(base.value, { method: 'DELETE' })
    messages.value = []
    failure.value = null
  }

  async function undoNote(entry: LiveActivity) {
    if (entry.ui?.kind !== 'note') return
    await api(`${base.value}/note/${entry.ui.feedbackId}`, { method: 'DELETE' })
    entry.undone = true
  }

  /** "Suggest for this lesson" on a video card: saves a request note for the agent and shows its chip with Undo. */
  async function suggestVideo(m: ChatMsg, url: string) {
    const r = await api<{ entry: LiveActivity }>(`${base.value}/video`, { method: 'POST', body: { messageId: m.id, url } })
    m.activity.push(r.entry)
  }

  async function sendToAgent(m: ChatMsg) {
    const r = await api<{ id: string }>(`${base.value}/note`, { method: 'POST', body: { messageId: m.id } })
    m.agentNote = { id: r.id }
  }

  async function undoAgentNote(m: ChatMsg) {
    if (!m.agentNote) return
    await api(`${base.value}/note/${m.agentNote.id}`, { method: 'DELETE' })
    m.agentNote.undone = true
  }

  return { base, messages, sending, failure, setHistory, send, retry, stop, clear, undoNote, suggestVideo, sendToAgent, undoAgentNote }
}
