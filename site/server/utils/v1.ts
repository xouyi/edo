import type { H3Event } from 'h3'
import { slugSchema } from '@edo/format'

export function slugParam(event: H3Event, name: string): string {
  const r = slugSchema.safeParse(getRouterParam(event, name))
  if (!r.success) throw new HttpProblem(400, 'invalid_slug', `invalid ${name} slug`, zodIssues(r.error))
  return r.data
}

/** Looks up the key owner's project by slug or throws 404. */
export async function ownedProject(userId: string, slug: string) {
  const { data, error } = await serviceClient().from('projects').select('id, slug').eq('user_id', userId).eq('slug', slug).maybeSingle()
  if (error) throw error
  if (!data) throw new HttpProblem(404, 'project_not_found', `unknown project "${slug}"`)
  return data as { id: string; slug: string }
}
