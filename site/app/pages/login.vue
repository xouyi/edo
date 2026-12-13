<script setup lang="ts">
import { useSignupOpen } from '~/composables/useSignupOpen'
import { CAPTCHA_FAILED_MESSAGE, isCaptchaError } from '~~/shared/utils/captcha'
definePageMeta({ layout: 'public' })
useHead({ title: 'Sign in · edo', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const route = useRoute()
const signupOpen = useSignupOpen()

const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref('')
// The account exists but its e-mail address is not confirmed yet.
const unconfirmed = ref(false)
const resent = ref('')
const resending = ref(false)
const siteKey = useTurnstileSiteKey()
const captchaToken = ref('')
const captcha = ref<{ reset: () => void }>()
const needCheck = computed(() => Boolean(siteKey.value) && !captchaToken.value)

// Sent here by the server or the API guard: the account is not allowed to use this site.
//   denied=1            closed mode: the address is not on the invitation list (or, in open mode, the account was removed)
//   denied=unconfirmed  the e-mail address has not been confirmed
const denied = typeof route.query.denied === 'string' ? route.query.denied : ''
const MSG_INVITE = 'This site is invitation-only, and this account is not on the list.'
const MSG_REMOVED = 'This account cannot use this site. It may have been removed.'
const MSG_CONFIRM = 'Confirm your e-mail address first. Open the link in the message we sent you.'
const deniedMessage = (reason: string) => (reason === 'unconfirmed' ? MSG_CONFIRM : signupOpen.value ? MSG_REMOVED : MSG_INVITE)

onMounted(async () => {
  if (denied) {
    await supabase.auth.signOut().catch(() => {})
    unconfirmed.value = denied === 'unconfirmed'
    error.value = deniedMessage(denied === 'unconfirmed' ? 'unconfirmed' : 'invitation')
  } else if (user.value) {
    await navigateTo('/')
  }
})

async function submit() {
  error.value = ''
  resent.value = ''
  unconfirmed.value = false
  busy.value = true
  try {
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.value.trim(), password: password.value, options: { captchaToken: captchaToken.value || undefined } })
    if (e) {
      if ((e as { code?: string }).code === 'email_not_confirmed') {
        unconfirmed.value = true
        error.value = MSG_CONFIRM
      } else if (isCaptchaError(e as { code?: string })) {
        error.value = CAPTCHA_FAILED_MESSAGE
      } else {
        error.value = 'Wrong email or password.'
      }
      return
    }
    // The access rule lives on the server: ask it before entering.
    try {
      await $fetch('/api/app/me')
    } catch (err) {
      await supabase.auth.signOut().catch(() => {})
      const reason = (err as { data?: { error?: { reason?: string } } }).data?.error?.reason ?? ''
      unconfirmed.value = reason === 'unconfirmed'
      error.value = deniedMessage(reason)
      return
    }
    await navigateTo('/', { replace: true })
  } finally {
    busy.value = false
    captcha.value?.reset() // a token works once
  }
}

async function resend() {
  resent.value = ''
  resending.value = true
  try {
    await $fetch('/api/public/auth/resend', { method: 'POST', body: { email: email.value.trim(), captchaToken: captchaToken.value || undefined } })
    resent.value = 'If that address is waiting for confirmation, a new link is on its way.'
  } catch (e) {
    error.value = errorMessage(e, 'Could not send the e-mail. Try again in a moment.')
  } finally {
    resending.value = false
    captcha.value?.reset()
  }
}
</script>

<template>
  <AuthShell
    title="Sign in to edo"
    :lead="signupOpen ? 'Your lessons are private to your account.' : 'Your lessons are private. Only the owner of this site can sign in; there is no sign-up.'"
  >
    <ElfCard class="w-full">
      <form @submit.prevent="submit">
        <ElfCardContent class="flex flex-col gap-4 pt-6">
          <ElfField label="Email" required>
            <ElfFieldControl>
              <ElfInput v-model="email" type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" class="h-11" />
            </ElfFieldControl>
          </ElfField>
          <div class="flex flex-col gap-1">
            <AuthPasswordField v-model="password" autocomplete="current-password" />
            <NuxtLink to="/forgot" class="-mr-2 inline-flex min-h-11 items-center self-end rounded-md px-2 text-sm text-primary underline underline-offset-4">Forgot password?</NuxtLink>
          </div>
          <TurnstileWidget ref="captcha" v-model="captchaToken" />
          <p v-if="error" role="alert" class="text-sm text-destructive-text">{{ error }}</p>
          <div v-if="unconfirmed && signupOpen && email" class="flex flex-col items-start gap-1">
            <ElfButton type="button" variant="outline" class="min-h-11" :loading="resending" :disabled="needCheck" @click="resend">Send the link again</ElfButton>
            <p v-if="resent" role="status" class="text-sm text-muted-foreground">{{ resent }}</p>
          </div>
        </ElfCardContent>
        <ElfCardFooter class="mt-4">
          <ElfButton type="submit" size="lg" class="h-11 w-full" :loading="busy" :disabled="!email || !password || needCheck">Sign in</ElfButton>
        </ElfCardFooter>
      </form>
    </ElfCard>
    <ElfButton v-if="signupOpen" as-child variant="outline" size="lg" class="h-11 w-full">
      <NuxtLink to="/signup">Create an account</NuxtLink>
    </ElfButton>
    <template #footer>
      <p class="flex flex-wrap items-center gap-x-3">
        <span>New to edo?</span>
        <NuxtLink to="/guide" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">How it works</NuxtLink>
        <NuxtLink to="/welcome" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Back to the overview</NuxtLink>
      </p>
    </template>
  </AuthShell>
</template>
