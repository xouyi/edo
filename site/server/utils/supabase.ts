import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const ASSET_BUCKET = 'edo-assets'

let service: SupabaseClient | undefined

/**
 * Service-role client. It bypasses RLS: every query made with it must filter by the owner.
 * The key is read from the process environment at runtime and never reaches the client bundle.
 */
export function serviceClient(): SupabaseClient {
  if (service) return service
  const url = useRuntimeConfig().public.supabase.url
  const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('Supabase URL or service-role key is not configured')
  service = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return service
}
