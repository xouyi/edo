// Everything except /login and /guide needs a Supabase session. The server enforces the same (and the allow-list)
// on every request; this only avoids a flash of protected UI and handles client-side navigation.
// /guide is the user manual: it contains no private data and calls no API.
const PUBLIC_PATHS = new Set(['/login', '/guide'])

export default defineNuxtRouteMiddleware((to) => {
  if (PUBLIC_PATHS.has(to.path.replace(/\/+$/, '') || '/')) return
  const user = useSupabaseUser()
  if (!user.value) return navigateTo('/login')
})
