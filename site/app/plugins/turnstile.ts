// EDO_TURNSTILE_SITE_KEY is read from the server environment at request time (not baked into the build), like the sign-up mode.
// Unset = no widget anywhere. It is a public key; the secret key lives only in the Supabase dashboard.
export default defineNuxtPlugin(() => {
  if (import.meta.server) useTurnstileSiteKey().value = (process.env.EDO_TURNSTILE_SITE_KEY || useRuntimeConfig().edoTurnstileSiteKey || '').trim()
})
