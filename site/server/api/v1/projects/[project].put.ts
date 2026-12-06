import { projectUpsertSchema } from '@edo/format'

export default defineApiHandler(async (event, auth) => {
  const slug = slugParam(event, 'project')
  const body = parseWith(projectUpsertSchema, await readBody(event).catch(() => undefined))
  const { error } = await serviceClient()
    .from('projects')
    .upsert(
      { user_id: auth.userId, slug, title: body.title, description: body.description, language: body.language, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,slug' },
    )
  if (error) throw error
  return { slug }
})
