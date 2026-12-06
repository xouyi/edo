// Dev only: with `EDO_FIXTURE=1 bun run dev` the server acts as a signed-in sample user (see dev/fixture).
// This makes the browser side agree: it fills in the user the Supabase module would have, and the badge text.
// Everything is behind `import.meta.dev`, a build-time constant, so production builds contain none of it.
export default defineNuxtPlugin(async (nuxtApp) => {
  const banner = useState<string | null>('edo-dev-banner', () => null)
  if (import.meta.dev && (banner.value || (import.meta.server && process.env.EDO_FIXTURE === '1'))) {
    const { FIXTURE_BADGE, FIXTURE_CLAIMS } = await import('~~/dev/fixture/client')
    banner.value = FIXTURE_BADGE
    const user = useSupabaseUser()
    const apply = () => { user.value = FIXTURE_CLAIMS as never }
    apply()
    // The Supabase module resets the user on every navigation; this hook is registered after its own.
    nuxtApp.hook('page:start', apply)
  }
})
