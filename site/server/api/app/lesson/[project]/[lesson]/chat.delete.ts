// Clears the chat, including the images stored for it.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { lesson } = await loadLesson(event, user)
  const rows = await user.db.from('chat_messages').select('images').eq('lesson_id', lesson.id).eq('user_id', user.id)
  if (rows.error) throw rows.error
  const refs = (rows.data as { images: { key: string }[] | null }[]).flatMap((r) => r.images ?? [])
  if (refs.length) {
    try {
      await removeImages(chatWriteStorage(user), user.id, lesson.id, refs)
    } catch {
      // The rows are what the owner sees; a leftover object in their own private prefix is harmless. Say so instead of failing the clear.
      console.error('[chat] could not remove some stored images')
    }
  }
  const { error } = await user.db.from('chat_messages').delete().eq('lesson_id', lesson.id).eq('user_id', user.id)
  if (error) throw error
  return { ok: true }
})
