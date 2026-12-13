import { z } from 'zod'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { name } = await readJson(event, z.object({ name: z.string().trim().min(1).max(80) }))
  await asHttp(enforceCount(user.owner, 'keys', () => user.db.from('api_keys').select('id', { count: 'exact', head: true }).eq('user_id', user.id).is('revoked_at', null)))
  const key = generateApiKey()
  const { data, error } = await user.db
    .from('api_keys')
    .insert({ user_id: user.id, name, prefix: apiKeyPrefix(key), key_hash: hashApiKey(key) })
    .select('id, name, prefix, created_at')
    .single()
  if (error) throw error
  setResponseHeader(event, 'Cache-Control', 'no-store')
  // The only time the full key leaves the server.
  return { key, id: data.id, name: data.name, prefix: data.prefix, createdAt: data.created_at }
})
