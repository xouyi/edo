import { projectUpsertSchema } from '@edo/format'

export default defineApiHandler(async (event, auth) => {
  const slug = slugParam(event, 'project')
  const body = parseWith(projectUpsertSchema, await readBody(event).catch(() => undefined))
  const db = serviceClient()
  // Updating an existing project is always allowed; only a new one counts against the limit (parallel creates may overshoot slightly).
  if (!auth.owner) {
    const { data: existing, error: ee } = await db.from('projects').select('id').eq('user_id', auth.userId).eq('slug', slug).maybeSingle()
    if (ee) throw ee
    if (!existing) await enforceCount(false, 'projects', () => db.from('projects').select('id', { count: 'exact', head: true }).eq('user_id', auth.userId))
  }
  const { error } = await db
    .from('projects')
    .upsert(
      { user_id: auth.userId, slug, title: body.title, description: body.description, language: body.language, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,slug' },
    )
  if (error) throw error
  return { slug }
})
