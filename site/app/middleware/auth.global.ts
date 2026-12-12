// Everything except the public pages needs a Supabase session. The server enforces the same (and the access rule) on
// every request; this only avoids a flash of protected UI and handles client-side navigation.
// The public pages are static text or auth forms: they contain no private data. `/signup` exists only when the server
// runs with EDO_SIGNUP=open (the flag comes from the server through `useSignupOpen`).
import { useSignupOpen } from '~/composables/useSignupOpen'

const PUBLIC_PATHS = new Set(['/welcome', '/login', '/guide', '/terms', '/privacy', '/forgot', '/reset', '/auth/error'])
// A signed-in visitor has no use for these (`/reset` is left out: it runs with the recovery session).
const SIGNED_OUT_ONLY = new Set(['/welcome', '/login', '/signup', '/forgot'])

export default defineNuxtRouteMiddleware((to) => {
  const path = to.path.replace(/\/+$/, '') || '/'
  if (path === '/signup' && !useSignupOpen().value) {
    return abortNavigation(createError({ statusCode: 404, statusMessage: 'This page does not exist.', fatal: true }))
  }
  const user = useSupabaseUser()
  // `/login?denied=...` is where the server sends a signed-in but not allowed account; it signs itself out there.
  if (user.value && SIGNED_OUT_ONLY.has(path) && !to.query.denied) return navigateTo('/')
  if (PUBLIC_PATHS.has(path) || path === '/signup') return
  if (!user.value) return navigateTo(path === '/' ? '/welcome' : '/login')
})
