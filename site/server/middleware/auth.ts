import { serverSupabaseUser } from '#supabase/server'

// Fail-closed gate in front of every route. Public: the landing page, the login page, the guide (static text, no data) and static build assets.
const PUBLIC_PREFIXES = ['/_nuxt/', '/_ipx/', '/icons/']
const PUBLIC_EXACT = new Set(['/welcome', '/login', '/guide', '/manifest.webmanifest', '/favicon.ico', '/robots.txt', '/og.png'])
const DEV_PREFIXES = ['/__', '/@', '/node_modules/']

function isPublic(path: string): boolean {
  if (PUBLIC_EXACT.has(path.replace(/\/+$/, '') || '/')) return true
  if (PUBLIC_PREFIXES.some((p) => path.startsWith(p))) return true
  return import.meta.dev && DEV_PREFIXES.some((p) => path.startsWith(p))
}

export default defineEventHandler(async (event) => {
  const url = getRequestURL(event)
  const path = url.pathname
  if (isPublic(path)) {
    // Someone who is already signed in has no use for the landing or login page. Only the cookie's claims are read here
    // (no database call); `/` still applies the allow-list. `?denied=1` must stay reachable, or it would loop.
    const bare = path.replace(/\/+$/, '')
    if ((bare === '/welcome' || bare === '/login') && !url.searchParams.has('denied') && getRequestHeader(event, 'cookie')?.includes('sb-')) {
      const claims = await serverSupabaseUser(event).catch(() => null)
      if (claims?.sub) return sendRedirect(event, '/', 302)
    }
    return
  }

  if (path.startsWith('/api/v1/')) {
    try {
      event.context.apiAuth = await authenticateApiKey(event)
    } catch (e) {
      if (e instanceof HttpProblem) return sendProblem(event, e)
      console.error('[api/v1] auth failure:', (e as Error)?.message)
      return sendProblem(event, new HttpProblem(500, 'internal_error', 'internal error'))
    }
    return
  }

  const session = await resolveSession(event)
  if ('user' in session) return

  const isApi = path.startsWith('/api/')
  if (isApi) {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    setResponseStatus(event, session.denied === 'anonymous' ? 401 : 403)
    return { error: { code: session.denied === 'anonymous' ? 'unauthorized' : 'forbidden', message: 'authentication required' } }
  }
  if (path === '/' && session.denied === 'anonymous') return sendRedirect(event, '/welcome', 302)
  return sendRedirect(event, session.denied === 'anonymous' ? '/login' : '/login?denied=1', 302)
})
