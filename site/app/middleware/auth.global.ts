// Everything except /login needs a Supabase session. The server enforces the same (and the allow-list)
// on every request; this only avoids a flash of protected UI and handles client-side navigation.
export default defineNuxtRouteMiddleware((to) => {
  if (to.path === '/login') return
  const user = useSupabaseUser()
  if (!user.value) return navigateTo('/login')
})
