// Serves one stored chat image to its owner only (the path is built from the session user and the lesson, never from the request).
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { lesson } = await loadLesson(event, user)
  const key = getRouterParam(event, 'name') ?? ''
  const media = mediaOfKey(key)
  if (!media) throw createError({ statusCode: 404, statusMessage: 'not found' })
  const blob = await downloadImage(user.storage, user.id, lesson.id, key)
  if (!blob) throw createError({ statusCode: 404, statusMessage: 'not found' })
  setResponseHeaders(event, {
    'Content-Type': media,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'private, max-age=31536000, immutable',
    'Content-Security-Policy': "sandbox; default-src 'none'; img-src data:",
    'Content-Disposition': 'inline',
    'Content-Length': blob.size,
  })
  return sendStream(event, blob.stream())
})
