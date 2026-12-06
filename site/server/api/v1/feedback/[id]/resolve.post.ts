import { z } from 'zod'

export default defineApiHandler(async (event, auth) => {
  const id = z.string().uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw new HttpProblem(400, 'invalid_id', 'feedback id must be a uuid')
  const { data, error } = await serviceClient()
    .from('feedback')
    .update({ resolved_at: new Date().toISOString() })
    .eq('id', id.data)
    .eq('user_id', auth.userId)
    .is('resolved_at', null)
    .select('id')
  if (error) throw error
  if (!data.length) {
    // Already resolved is fine; unknown (or someone else's) id is a 404.
    const { data: exists } = await serviceClient().from('feedback').select('id').eq('id', id.data).eq('user_id', auth.userId).maybeSingle()
    if (!exists) throw new HttpProblem(404, 'feedback_not_found', 'unknown feedback id')
  }
  return { ok: true }
})
