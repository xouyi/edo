// The only thing the browser learns about access control: whether sign-up is open. Read from the server environment at
// request time (not baked into the build), so one deployment answers the same way in the page and in the middleware.
import { useSignupOpen } from '~/composables/useSignupOpen'
import { parseSignupMode } from '~~/shared/utils/access'

export default defineNuxtPlugin(() => {
  const open = useSignupOpen()
  if (import.meta.server) open.value = parseSignupMode(process.env.EDO_SIGNUP ?? useRuntimeConfig().edoSignup) === 'open'
})
