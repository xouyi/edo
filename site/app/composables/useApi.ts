/** Signs out and returns to /login when the server says the session is gone or not allowed. */
async function onAuthFailure(status: number, reason?: string) {
  const supabase = useSupabaseClient()
  await supabase.auth.signOut().catch(() => {})
  await navigateTo(status === 403 ? (reason === 'unconfirmed' ? '/login?denied=unconfirmed' : '/login?denied=1') : '/login', { replace: true })
}

type FetchOpts = Parameters<typeof $fetch>[1]

/** `$fetch` for the app's own API, with the auth-failure handling above. */
export async function api<T>(url: string, opts?: FetchOpts): Promise<T> {
  try {
    return (await $fetch(url, opts as never)) as T
  } catch (e) {
    const status = (e as { statusCode?: number; status?: number }).statusCode ?? (e as { status?: number }).status
    if (import.meta.client && (status === 401 || status === 403)) await onAuthFailure(status, (e as { data?: { error?: { reason?: string } } }).data?.error?.reason)
    throw e
  }
}

/** `useFetch` with the same handling. */
export function useApiFetch<T>(url: string | (() => string), opts: Record<string, unknown> = {}) {
  return useFetch<T>(url as never, {
    ...opts,
    onResponseError: ({ response }: { response: { status: number } }) => {
      if (import.meta.client && (response.status === 401 || response.status === 403)) void onAuthFailure(response.status, (response as { _data?: { error?: { reason?: string } } })._data?.error?.reason)
    },
  } as never)
}

export function errorMessage(e: unknown, fallback = 'Something went wrong.'): string {
  const d = e as { data?: { statusMessage?: string; message?: string } }
  return d?.data?.statusMessage || d?.data?.message || fallback
}

/** English message for a failed AI call, from the `data.code` the server routes attach. */
export function aiErrorMessage(e: unknown): string {
  const code = (e as { data?: { data?: { code?: string; retryAfterSec?: number } } })?.data?.data
  switch (code?.code) {
    case 'ai_not_configured': return 'AI is off. Add your Claude API key in Settings.'
    case 'rate_limited': return `Too many requests. Try again ${code.retryAfterSec ? `in ${code.retryAfterSec}s` : 'in a moment'}.`
    case 'ai_refused': return 'The model declined to answer this request.'
    default: return 'The AI cannot answer right now. Try again in a moment.'
  }
}
