/** Signs out and returns to /login when the server says the session is gone or not allowed. */
async function onAuthFailure(status: number) {
  const supabase = useSupabaseClient()
  await supabase.auth.signOut().catch(() => {})
  await navigateTo(status === 403 ? '/login?denied=1' : '/login', { replace: true })
}

type FetchOpts = Parameters<typeof $fetch>[1]

/** `$fetch` for the app's own API, with the auth-failure handling above. */
export async function api<T>(url: string, opts?: FetchOpts): Promise<T> {
  try {
    return (await $fetch(url, opts as never)) as T
  } catch (e) {
    const status = (e as { statusCode?: number; status?: number }).statusCode ?? (e as { status?: number }).status
    if (import.meta.client && (status === 401 || status === 403)) await onAuthFailure(status)
    throw e
  }
}

/** `useFetch` with the same handling. */
export function useApiFetch<T>(url: string | (() => string), opts: Record<string, unknown> = {}) {
  return useFetch<T>(url as never, {
    ...opts,
    onResponseError: ({ response }: { response: { status: number } }) => {
      if (import.meta.client && (response.status === 401 || response.status === 403)) void onAuthFailure(response.status)
    },
  } as never)
}

export function errorMessage(e: unknown, fallback = 'Bir şeyler ters gitti.'): string {
  const d = e as { data?: { statusMessage?: string; message?: string } }
  return d?.data?.statusMessage || d?.data?.message || fallback
}

/** Turkish message for a failed AI call, from the `data.code` the server routes attach. */
export function aiErrorMessage(e: unknown): string {
  const code = (e as { data?: { data?: { code?: string; retryAfterSec?: number } } })?.data?.data
  switch (code?.code) {
    case 'ai_not_configured': return 'Yapay zekâ kapalı: sunucuda ANTHROPIC_API_KEY ayarlı değil.'
    case 'rate_limited': return `Çok fazla istek gönderdin. ${code.retryAfterSec ? `${code.retryAfterSec} sn sonra` : 'Biraz sonra'} tekrar dene.`
    case 'ai_refused': return 'Model bu isteği yanıtlamayı reddetti.'
    default: return 'Yapay zekâ şu an yanıt veremiyor. Biraz sonra tekrar dene.'
  }
}
