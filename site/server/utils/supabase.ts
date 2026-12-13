import { createClient } from '@supabase/supabase-js'

export const ASSET_BUCKET = 'edo-assets'

function create(url: string, key: string) {
  return createClient(url, key, { db: { schema: 'edo' }, auth: { persistSession: false, autoRefreshToken: false } })
}

let service: ReturnType<typeof create> | undefined

/**
 * Service-role client. It bypasses RLS: every query made with it must filter by the owner.
 * Queries and rpc() go to the `edo` schema; `.storage` is unaffected. The key is read from the process environment at runtime and never reaches the client bundle.
 */
/**
 * Storage for WRITING chat images: the service role, because no browser role may write to the bucket (the server validates
 * size, count and type first). Callers build the path from the session user, never from the request.
 */
export function chatWriteStorage(user: { storage: unknown }) {
  // Dev only (removed from production builds): fixture mode has no Supabase, its in-memory storage stands in.
  if (import.meta.dev && process.env.EDO_FIXTURE === '1') return user.storage as ReturnType<typeof create>['storage']
  return serviceClient().storage
}

export function serviceClient() {
  if (service) return service
  const url = useRuntimeConfig().public.supabase.url
  const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('Supabase URL or service-role key is not configured')
  service = create(url, key)
  return service
}
