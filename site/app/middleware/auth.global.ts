// Everything except /welcome, /login and /guide needs a Supabase session. The server enforces the same (and the allow-list)
// on every request; this only avoids a flash of protected UI and handles client-side navigation.
// /welcome and /guide are public text: they contain no private data and call no API.
const PUBLIC_PATHS = new Set(['/welcome', '/login', '/guide'])
// A signed-in visitor has no use for these two.
const SIGNED_OUT_ONLY = new Set(['/welcome', '/login'])

export default defineNuxtRouteMiddleware((to) => {
  const path = to.path.replace(/\/+$/, '') || '/'
  const user = useSupabaseUser()
  // `/login?denied=1` is where the server sends a signed-in but not allowed account; it signs itself out there.
  if (user.value && SIGNED_OUT_ONLY.has(path) && to.query.denied !== '1') return navigateTo('/')
  if (PUBLIC_PATHS.has(path)) return
  if (!user.value) return navigateTo(path === '/' ? '/welcome' : '/login')
})
