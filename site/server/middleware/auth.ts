import { currentSignupMode } from '../utils/session'
// Fail-closed gate in front of every route. Public: the landing page, the auth pages, the guide and the placeholder legal
// pages (static text, no data), and static build assets. `/signup` is public only when EDO_SIGNUP=open; otherwise it does
// not exist (404) and never reaches the page renderer.
const PUBLIC_PREFIXES = ['/_nuxt/', '/_ipx/', '/icons/', '/api/public/']
const PUBLIC_EXACT = new Set([
  '/welcome', '/login', '/guide', '/terms', '/privacy', '/forgot', '/reset', '/auth/confirm', '/auth/error',
  '/manifest.webmanifest', '/favicon.ico', '/robots.txt', '/og.png',
])
const DEV_PREFIXES = ['/__', '/@', '/node_modules/']
// Signed-in visitors have no use for these (`/reset` and `/auth/*` are left out on purpose: they run with a fresh session).
const SIGNED_OUT_ONLY = new Set(['/welcome', '/login', '/signup', '/forgot'])
// Pages whose responses must never be cached or indexed (they carry tokens in the URL or live session state).
const NO_STORE = (p: string) => ['/login', '/signup', '/forgot', '/reset'].includes(p) || p.startsWith('/auth/') || p.startsWith('/api/public/')
const NO_INDEX = (p: string) => NO_STORE(p) || p === '/terms' || p === '/privacy'

function bare(path: string): string {
  return path.replace(/\/+$/, '') || '/'
}

function isPublic(path: string, signupOpen: boolean): boolean {
  const p = bare(path)
  if (PUBLIC_EXACT.has(p)) return true
  if (p === '/signup') return signupOpen
  if (PUBLIC_PREFIXES.some((x) => path.startsWith(x))) return true
  return import.meta.dev && DEV_PREFIXES.some((x) => path.startsWith(x))
}

export default defineEventHandler(async (event) => {
  const url = getRequestURL(event)
  const path = url.pathname
  const p = bare(path)

  if (NO_STORE(p)) setResponseHeader(event, 'Cache-Control', 'no-store')
  if (NO_INDEX(p)) setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')

  const open = currentSignupMode() === 'open'
  // Closed mode: there is no sign-up page. Same answer as for any other unknown page, for signed-in and anonymous visitors alike.
  if (p === '/signup' && !open) throw createError({ statusCode: 404, statusMessage: 'This page does not exist.' })

  if (isPublic(path, open)) {
    // Someone who is already signed in (and allowed) has no use for the landing or auth pages. `?denied=...` must stay
    // reachable, or the sign-out it triggers would loop. Without a cookie nothing is looked up.
    if (SIGNED_OUT_ONLY.has(p) && !url.searchParams.has('denied') && getRequestHeader(event, 'cookie')?.includes('sb-')) {
      const s = await resolveSession(event)
      if ('user' in s) return sendRedirect(event, '/', 302)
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
    return {
      error: {
        code: session.denied === 'anonymous' ? 'unauthorized' : 'forbidden',
        message: 'authentication required',
        ...(session.denied === 'unconfirmed' ? { reason: 'unconfirmed' } : {}),
      },
    }
  }
  if (path === '/' && session.denied === 'anonymous') return sendRedirect(event, '/welcome', 302)
  const to = session.denied === 'anonymous' ? '/login' : session.denied === 'unconfirmed' ? '/login?denied=unconfirmed' : '/login?denied=1'
  return sendRedirect(event, to, 302)
})
