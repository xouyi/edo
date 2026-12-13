import { z } from 'zod'

const bodySchema = z.object({
  message: z.string().trim().max(LIMITS.userMessageChars).default(''),
  quotes: z.array(z.string().trim().min(1).max(LIMITS.quoteChars * 2)).max(LIMITS.quotesPerMessage).default([]),
  /** Answer the last question again (the previous answer is deleted). */
  regenerate: z.boolean().optional(),
})

/** JSON body, or multipart/form-data with a `payload` JSON field and up to four `image` files (no base64 overhead against the 4.5 MB request limit). */
async function readInput(event: Parameters<typeof readJson>[0]) {
  const type = getRequestHeader(event, 'content-type') ?? ''
  if (!type.startsWith('multipart/form-data')) return { body: await readJson(event, bodySchema), files: [] as Uint8Array[] }
  // Without a declared size the limit below could not be enforced before the whole body is in memory.
  if (!getRequestHeader(event, 'content-length')) throw createError({ statusCode: 411, statusMessage: 'Content-Length is required' })
  const len = Number(getRequestHeader(event, 'content-length') ?? 0)
  if (len > LIMITS.imagesTotalBytes + 200_000) throw createError({ statusCode: 413, statusMessage: 'request too large', data: { code: 'image_too_large' } })
  const parts = await readMultipartFormData(event).catch(() => undefined)
  if (!parts) throw createError({ statusCode: 400, statusMessage: 'invalid body' })
  const payload = parts.find((p) => p.name === 'payload')
  let json: unknown
  try { json = JSON.parse(payload?.data.toString('utf8') ?? '{}') } catch { throw createError({ statusCode: 400, statusMessage: 'invalid body' }) }
  const r = bodySchema.safeParse(json)
  if (!r.success) throw createError({ statusCode: 400, statusMessage: 'invalid body', data: { issues: zodIssues(r.error) } })
  return { body: r.data, files: parts.filter((p) => p.name === 'image' && p.data.length).map((p) => new Uint8Array(p.data)) }
}

// Streams newline-delimited JSON events (see TutorEvent): start, delta, tool_start, tool_result, then done or error.
// Problems found before the stream starts (no key, rate limit, bad input) are ordinary JSON errors.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { body, files } = await readInput(event)
  const { project, lesson } = await loadLesson(event, user)
  const { client, model } = await requireClaude(user)
  enforceAiLimit(event, user.id, 'chat')

  let checked: CheckedImage[]
  try {
    checked = checkImages(files)
  } catch (e) {
    if (e instanceof ImageError) throw createError({ statusCode: e.code === 'image_too_large' ? 413 : 400, statusMessage: e.code, data: { code: e.code } })
    throw e
  }

  const { version, context } = await currentVersion(user, lesson, project.language as string)
  const quotes = body.quotes
  const columns = 'id, role, content, quotes, images'
  const hist = await user.db.from('chat_messages').select(columns).eq('lesson_id', lesson.id).eq('user_id', user.id).order('created_at', { ascending: false }).limit(LIMITS.historyMessages + 4)
  if (hist.error) throw hist.error
  type Row = { id: string; role: 'user' | 'assistant'; content: string; quotes: string[] | null; images: ChatImageRef[] | null }
  let rows = (hist.data as Row[]).reverse()

  // The question being answered: the new one (saved now), or, on retry, the last one (its old answer is deleted).
  let current: { text: string; quotes: string[]; refs: ChatImageRef[]; userMessageId: string }
  if (body.regenerate) {
    const lastUser = [...rows].reverse().find((r) => r.role === 'user')
    if (!lastUser) throw createError({ statusCode: 400, statusMessage: 'nothing to retry' })
    const after = rows.slice(rows.indexOf(lastUser) + 1).map((r) => r.id)
    if (after.length) {
      const del = await user.db.from('chat_messages').delete().in('id', after).eq('user_id', user.id)
      if (del.error) throw del.error
    }
    rows = rows.slice(0, rows.indexOf(lastUser))
    current = { text: lastUser.content, quotes: lastUser.quotes ?? [], refs: lastUser.images ?? [], userMessageId: lastUser.id }
  } else {
    if (!body.message && !checked.length) throw createError({ statusCode: 400, statusMessage: 'invalid body', data: { issues: ['message or image is required'] } })
    // Quotas before anything is stored (owners exempt): messages in this lesson, and room for the images.
    await asHttp(enforceCount(user.owner, 'chat', () => user.db.from('chat_messages').select('id', { count: 'exact', head: true }).eq('lesson_id', lesson.id).eq('user_id', user.id)))
    if (checked.length && !user.owner) {
      const { data: u, error: ue } = await serviceClient().rpc('edo_usage', { p_user: user.id })
      if (ue) throw ue
      const used = usageFromRow(Array.isArray(u) ? u[0] : u).storageBytes
      if (used + checked.reduce((n, i) => n + i.bytes.length, 0) > quotaLimits().storageBytes) await asHttp(Promise.reject(new QuotaError('storage', used)))
    }
    const refs = checked.length ? await storeImages(chatWriteStorage(user), user.id, lesson.id, checked).catch((e) => {
      console.error('[chat] image upload failed:', (e as Error)?.name)
      throw createError({ statusCode: 502, statusMessage: 'could not store the image', data: { code: 'image_store_failed' } })
    }) : []
    const saved = await user.db
      .from('chat_messages')
      .insert({ user_id: user.id, lesson_id: lesson.id, version, role: 'user', content: body.message, quotes, images: refs })
      .select('id')
      .single()
    if (saved.error) {
      await removeImages(chatWriteStorage(user), user.id, lesson.id, refs).catch(() => {})
      throw saved.error
    }
    current = { text: body.message, quotes, refs, userMessageId: saved.data.id as string }
  }

  // Images are sent with the current turn; of the earlier ones only the newest turn that has any is sent again (token cost).
  const history: HistoryTurn[] = rows.map((r) => ({ role: r.role, content: r.content, quotes: r.quotes ?? [] }))
  const lastWithImages = [...rows].reverse().find((r) => r.role === 'user' && (r.images?.length ?? 0) > 0)
  for (const [i, r] of rows.entries()) {
    const n = r.images?.length ?? 0
    if (!n) continue
    if (r === lastWithImages) history[i]!.images = await loadImageData(user.storage, user.id, lesson.id, r.images!)
    else history[i]!.droppedImages = n
  }
  const currentImages = body.regenerate ? await loadImageData(user.storage, user.id, lesson.id, current.refs) : checked.map(imageData)

  const webSearch = tutorWebSearch(true)
  const exec = createToolExecutor({
    db: user.db,
    userId: user.id,
    owner: user.owner,
    lessonId: lesson.id,
    version,
    context,
    claude: { client, model },
    seal: (q) => sealPractice(user.id, q),
    // Fixture mode (dev only): oEmbed is stubbed so find_videos needs no network.
    videos: import.meta.dev && process.env.EDO_FIXTURE === '1' ? { verify: (await import('../../../../../../dev/fixture/oembed')).fixtureVerify } : undefined,
  })
  const run: TutorRun = {
    client,
    model,
    system: tutorSystem(context, { webSearch }),
    messages: buildMessages(history, { text: current.text, quotes: current.quotes, images: currentImages }),
    tools: tutorTools({ webSearch }),
    exec,
  }

  const abort = new AbortController()
  event.node.req.on('close', () => abort.abort())
  // A stuck connection must not keep spending: whatever happens, a turn ends after this long.
  const deadline = setTimeout(() => abort.abort(), 100_000)
  run.signal = abort.signal
  const enc = new TextEncoder()
  const line = (o: TutorEvent) => enc.encode(`${JSON.stringify(o)}\n`)

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = ''
      const events: TutorEvent[] = []
      const send = (e: TutorEvent) => { try { controller.enqueue(line(e)) } catch { /* the client is gone */ } }
      const save = async () => {
        if (!full.trim() && !events.length) return null
        const ins = await user.db
          .from('chat_messages')
          .insert({ user_id: user.id, lesson_id: lesson.id, version, role: 'assistant', content: full, activity: foldActivity(events) })
          .select('id')
          .single()
        if (ins.error) throw ins.error
        return ins.data.id as string
      }
      send({ t: 'start', userMessageId: current.userMessageId, images: current.refs })
      try {
        for await (const ev of runTutor(run)) {
          if (ev.t === 'delta') full += ev.text
          else events.push(ev)
          send(ev)
        }
        if (abort.signal.aborted) {
          // Stopped by the learner (or the deadline): keep what they saw so a reload shows the same thing.
          await save().catch(() => {})
        } else {
          const id = await save()
          send({ t: 'done', messageId: id ?? undefined })
        }
      } catch (e) {
        if (!abort.signal.aborted) {
          console.error('[ai] chat failed:', e instanceof AiError ? e.kind : ((e as { status?: number })?.status ?? (e as Error)?.name))
          // Keep partial work (a saved note must stay visible with its Undo).
          await save().catch(() => {})
          send({ t: 'error', code: e instanceof AiError && e.kind === 'refused' ? 'ai_refused' : 'ai_failed' })
        } else await save().catch(() => {})
      } finally {
        clearTimeout(deadline)
        controller.close()
      }
    },
  })
  setResponseHeader(event, 'Content-Type', 'application/x-ndjson; charset=utf-8')
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseHeader(event, 'X-Accel-Buffering', 'no')
  return sendStream(event, stream)
})
