import { z } from 'zod'

const bodySchema = z.object({
  message: z.string().trim().min(1).max(LIMITS.userMessageChars),
  quote: z.string().trim().max(LIMITS.quoteChars).optional(),
})

// Streams newline-delimited JSON: {t:'delta',text} ... then {t:'done'} or {t:'error',code}.
// Problems found before the stream starts (no key, rate limit, bad input) are ordinary JSON errors.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readJson(event, bodySchema)
  const { project, lesson } = await loadLesson(event, user)
  const { client, model } = requireClaude()
  enforceAiLimit(event, user.id, 'chat')

  const { version, context } = await currentVersion(user, lesson, project.language as string)
  const hist = await user.db
    .from('chat_messages')
    .select('role, content')
    .eq('lesson_id', lesson.id)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(LIMITS.historyMessages)
  if (hist.error) throw hist.error
  const history = hist.data.reverse() as ChatTurn[]

  const userText = composeUserMessage(body.message, body.quote)
  const saved = await user.db.from('chat_messages').insert({ user_id: user.id, lesson_id: lesson.id, version, role: 'user', content: userText })
  if (saved.error) throw saved.error

  const abort = new AbortController()
  event.node.req.on('close', () => abort.abort())
  const params = tutorRequest(model, context, history, userText)
  const enc = new TextEncoder()
  const line = (o: object) => enc.encode(`${JSON.stringify(o)}\n`)

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = ''
      try {
        for await (const text of streamTutor(client, params, abort.signal)) {
          full += text
          controller.enqueue(line({ t: 'delta', text }))
        }
        const ins = await user.db.from('chat_messages').insert({ user_id: user.id, lesson_id: lesson.id, version, role: 'assistant', content: full })
        if (ins.error) throw ins.error
        controller.enqueue(line({ t: 'done' }))
      } catch (e) {
        if (!abort.signal.aborted) {
          console.error('[ai] chat failed:', e instanceof AiError ? e.kind : ((e as { status?: number })?.status ?? (e as Error)?.name))
          controller.enqueue(line({ t: 'error', code: e instanceof AiError && e.kind === 'refused' ? 'ai_refused' : 'ai_failed' }))
        }
      } finally {
        controller.close()
      }
    },
  })
  setResponseHeader(event, 'Content-Type', 'application/x-ndjson; charset=utf-8')
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseHeader(event, 'X-Accel-Buffering', 'no')
  return sendStream(event, stream)
})
