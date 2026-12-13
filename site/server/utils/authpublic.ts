import { currentSignupMode } from './session'
import { createClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'

/** A Supabase client with the publishable key and no session: for calls that act on behalf of nobody (sign-up, recovery mail). */
export function anonClient() {
  const { url, key } = useRuntimeConfig().public.supabase
  if (!url || !key) throw createError({ statusCode: 503, statusMessage: 'Supabase is not configured' })
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'implicit' } })
}

export function clientIp(event: H3Event): string {
  // X-Forwarded-For is believed only where a proxy we know of overwrites it (Vercel, or the operator's own proxy with
  // EDO_TRUST_PROXY=1). Anywhere else the client writes it and could dodge the per-IP limits.
  const proxied = Boolean(process.env.VERCEL) || process.env.EDO_TRUST_PROXY === '1'
  return getRequestIP(event, { xForwardedFor: proxied }) || 'unknown'
}

/** Throws a 429 with Retry-After when the limiter says no. */
export function limitOr429(event: H3Event, check: (id: string) => { ok: boolean; retryAfterSec: number }, id: string) {
  const r = check(id)
  if (r.ok) return
  setResponseHeader(event, 'Retry-After', r.retryAfterSec)
  throw createError({ statusCode: 429, statusMessage: `Too many attempts. Try again in ${Math.max(1, Math.ceil(r.retryAfterSec / 60))} min.`, data: { code: 'rate_limited', retryAfterSec: r.retryAfterSec } })
}

/** Public auth routes exist in `open` mode only (sign-up and its resend); in `closed` mode they answer exactly like an unknown URL. */
export function requireOpenSignup() {
  if (currentSignupMode() !== 'open') throw createError({ statusCode: 404, statusMessage: 'Not Found' })
}

type AuthErr = { code?: string; status?: number; message?: string } | null | undefined
export const isRateLimitError = (e: AuthErr) => e?.code === 'over_email_send_rate_limit' || e?.code === 'over_request_rate_limit' || e?.status === 429
