import { youtubeId } from '@edo/format'
import { z } from 'zod'

const bodySchema = z.object({ messageId: z.string().uuid(), url: z.string().max(300) })

// "Suggest for this lesson" on a video card in the chat: saves a `request` note for the coding agent (same feedback table and shape as
// the tutor's save_note) asking it to add the video to the lesson's `videos` list and push again. The title and URL are taken from the
// verified card stored with the message, never from the request body, so only a video the server checked can be suggested.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readJson(event, bodySchema)
  const id = youtubeId(body.url)
  if (!id) throw createError({ statusCode: 400, statusMessage: 'invalid body', data: { issues: ['not a YouTube video URL'] } })
  const { lesson } = await loadLesson(event, user)
  await asHttp(enforceFeedback(user.db, user))
  const msg = await user.db.from('chat_messages').select('id, activity').eq('id', body.messageId).eq('lesson_id', lesson.id).eq('user_id', user.id).eq('role', 'assistant').maybeSingle()
  if (msg.error) throw msg.error
  if (!msg.data) throw createError({ statusCode: 404, statusMessage: 'not found' })
  const act = ((msg.data as { activity: ActivityEntry[] | null }).activity ?? [])
  let video: { url: string; title: string; channel: string; why?: string } | undefined
  for (const a of act) if (a.ui?.kind === 'videos') video ??= a.ui.items.find((v) => youtubeId(v.url) === id)
  if (!video) throw createError({ statusCode: 404, statusMessage: 'not found' })
  if (act.some((a) => a.videoUrl === video.url && a.ui?.kind === 'note' && !a.undone)) throw createError({ statusCode: 409, statusMessage: 'already suggested' })

  const title = video.title.replace(/\s+/g, ' ').trim().slice(0, 200)
  const comment = `[Video suggested] "${title}"${video.channel ? ` (${video.channel})` : ''} ${video.url} . Please add it to this lesson's videos list (url, title, channel, one-line why) and push the lesson again.`.slice(0, 1500)
  const ins = await user.db
    .from('feedback')
    .insert({ user_id: user.id, lesson_id: lesson.id, version: lesson.version, kind: 'request', quote: null, comment })
    .select('id')
    .single()
  if (ins.error) throw ins.error

  const entry: ActivityEntry = {
    id: `vid-${ins.data.id as string}`,
    tool: 'suggest_video',
    label: 'Suggested a video',
    ok: true,
    summary: 'Suggested a video for this lesson',
    videoUrl: video.url,
    ui: { kind: 'note', feedbackId: ins.data.id as string, noteKind: 'request', text: `Add the video "${title}" to this lesson`, request: true },
  }
  const up = await user.db.from('chat_messages').update({ activity: [...act, entry] }).eq('id', body.messageId).eq('user_id', user.id)
  if (up.error) throw up.error
  return { entry }
})
