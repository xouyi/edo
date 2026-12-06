// Fail-closed gate in front of every route. Public: the login page, the guide (static text, no data) and static build assets.
const PUBLIC_PREFIXES = ['/_nuxt/', '/_ipx/', '/icons/']
const PUBLIC_EXACT = new Set(['/login', '/guide', '/manifest.webmanifest', '/favicon.ico', '/robots.txt'])
const DEV_PREFIXES = ['/__', '/@', '/node_modules/']

function isPublic(path: string): boolean {
  if (PUBLIC_EXACT.has(path.replace(/\/+$/, '') || '/')) return true
  if (PUBLIC_PREFIXES.some((p) => path.startsWith(p))) return true
  return import.meta.dev && DEV_PREFIXES.some((p) => path.startsWith(p))
}

export default defineEventHandler(async (event) => {
  const path = getRequestURL(event).pathname
  if (isPublic(path)) return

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
  return sendRedirect(event, session.denied === 'anonymous' ? '/login' : '/login?denied=1', 302)
})
