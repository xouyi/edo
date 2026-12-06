export default defineEventHandler(async (event) => {
  const { db } = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { data, error } = await db.from('api_keys').select('id, name, prefix, created_at, last_used_at, revoked_at').order('created_at', { ascending: false })
  if (error) throw error
  return { keys: data.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, createdAt: k.created_at, lastUsedAt: k.last_used_at, revokedAt: k.revoked_at })) }
})
