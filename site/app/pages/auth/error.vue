<script setup lang="ts">
import { useSignupOpen } from '~/composables/useSignupOpen'
import { normalizeEmail } from '~~/shared/utils/password'
// Where /auth/confirm sends a link that did not verify (expired, used already, malformed, or too many attempts).
definePageMeta({ layout: 'public' })
useHead({ title: 'Link problem · edo', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
const route = useRoute()
const signupOpen = useSignupOpen()
const recovery = route.query.type === 'recovery'
const tooMany = route.query.reason === 'rate'

const email = ref('')
const busy = ref(false)
const sent = ref(false)
const error = ref('')
const siteKey = useTurnstileSiteKey()
const captchaToken = ref('')
const captcha = ref<{ reset: () => void }>()
async function resend() {
  error.value = ''
  busy.value = true
  try {
    await $fetch('/api/public/auth/resend', { method: 'POST', body: { email: email.value.trim(), captchaToken: captchaToken.value || undefined } })
    sent.value = true
  } catch (e) {
    error.value = errorMessage(e, 'Could not send the e-mail. Try again in a moment.')
  } finally {
    busy.value = false
    captcha.value?.reset() // a token works once
  }
}
</script>

<template>
  <AuthShell :title="tooMany ? 'Too many attempts' : 'This link no longer works'">
    <ElfCard class="w-full">
      <ElfCardContent class="flex flex-col gap-4 pt-6">
        <p v-if="tooMany" class="leading-relaxed" role="alert">Wait a few minutes, then open the link from your e-mail again.</p>
        <template v-else>
          <p class="leading-relaxed" role="alert">
            {{ recovery ? 'The password reset link has expired, or it was already used.' : 'The confirmation link has expired, or it was already used.' }}
          </p>
          <p class="text-sm leading-relaxed text-muted-foreground">
            Links work once. Some mail programs open them in advance to check for viruses, which uses them up: ask for a new one and open it
            straight away.
          </p>
        </template>
        <form v-if="!recovery && !tooMany && signupOpen && !sent" class="flex flex-col gap-3" novalidate @submit.prevent="resend">
          <ElfField label="Email" required>
            <ElfFieldControl>
              <ElfInput v-model="email" type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" class="h-11" />
            </ElfFieldControl>
          </ElfField>
          <TurnstileWidget ref="captcha" v-model="captchaToken" />
          <p v-if="error" role="alert" class="text-sm text-destructive-text">{{ error }}</p>
          <ElfButton type="submit" size="lg" class="h-11 w-full" :loading="busy" :disabled="normalizeEmail(email) === null || (Boolean(siteKey) && !captchaToken)">Send a new confirmation link</ElfButton>
        </form>
        <p v-if="sent" role="status" class="text-sm">If that address is waiting for confirmation, a new link is on its way.</p>
      </ElfCardContent>
      <ElfCardFooter class="flex flex-col items-stretch gap-2">
        <ElfButton v-if="recovery" as-child size="lg" class="h-11 w-full"><NuxtLink to="/forgot">Request a new reset link</NuxtLink></ElfButton>
        <ElfButton as-child variant="outline" size="lg" class="h-11 w-full"><NuxtLink to="/login">Back to sign in</NuxtLink></ElfButton>
      </ElfCardFooter>
    </ElfCard>
  </AuthShell>
</template>
