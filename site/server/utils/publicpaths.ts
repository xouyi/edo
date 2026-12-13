// Which paths need no session. Pure (no Nitro imports) so the rule has a test: this list is the site's security boundary.
const PUBLIC_PREFIXES = ['/_nuxt/', '/_ipx/', '/icons/', '/api/public/']
const PUBLIC_EXACT = new Set([
  '/welcome', '/login', '/guide', '/terms', '/privacy', '/forgot', '/reset', '/auth/confirm', '/auth/error',
  '/manifest.webmanifest', '/favicon.ico', '/robots.txt', '/og.png',
])
const DEV_PREFIXES = ['/__', '/@', '/node_modules/']

/** The path without trailing slashes ("/" stays "/"). */
export function barePath(path: string): string {
  return path.replace(/\/+$/, '') || '/'
}

/** `/signup` is public only when sign-up is open; the dev-server prefixes only in a dev build. Everything else needs a session. */
export function isPublicPath(path: string, signupOpen: boolean, dev = false): boolean {
  const p = barePath(path)
  if (PUBLIC_EXACT.has(p)) return true
  if (p === '/signup') return signupOpen
  if (PUBLIC_PREFIXES.some((x) => path.startsWith(x))) return true
  return dev && DEV_PREFIXES.some((x) => path.startsWith(x))
}
