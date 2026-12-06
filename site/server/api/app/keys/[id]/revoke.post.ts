import { z } from 'zod'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = z.string().uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 400, statusMessage: 'invalid id' })
  const { data, error } = await user.db.from('api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', id.data).is('revoked_at', null).select('id')
  if (error) throw error
  if (!data.length) throw createError({ statusCode: 404, statusMessage: 'not found' })
  return { ok: true }
})
