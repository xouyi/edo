<script setup lang="ts">
import { normalizeEmail } from '~~/shared/utils/password'
definePageMeta({ layout: 'public' })
useHead({ title: 'Reset password · edo', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
const route = useRoute()

const email = ref('')
const busy = ref(false)
const error = ref('')
const sent = ref(false)
const siteKey = useTurnstileSiteKey()
const captchaToken = ref('')
const captcha = ref<{ reset: () => void }>()
// /reset sends people here when its link no longer works.
const expired = route.query.expired === '1'
const emailOk = computed(() => normalizeEmail(email.value) !== null && (!siteKey.value || Boolean(captchaToken.value)))

async function submit() {
  if (!emailOk.value) return
  error.value = ''
  busy.value = true
  try {
    await $fetch('/api/public/auth/recover', { method: 'POST', body: { email: email.value.trim(), captchaToken: captchaToken.value || undefined } })
    sent.value = true
  } catch (e) {
    error.value = errorMessage(e, 'Could not send the request. Try again in a moment.')
  } finally {
    busy.value = false
    captcha.value?.reset() // a token works once
  }
}
</script>

<template>
  <AuthShell v-if="!sent" title="Reset your password" lead="Enter your e-mail address and we will send you a link to choose a new password.">
    <ElfAlert v-if="expired" variant="info">
      <ElfAlertTitle>That link no longer works</ElfAlertTitle>
      <ElfAlertDescription>It may have expired or been used already. Ask for a new one here.</ElfAlertDescription>
    </ElfAlert>
    <ElfCard class="w-full">
      <form novalidate @submit.prevent="submit">
        <ElfCardContent class="flex flex-col gap-4 pt-6">
          <ElfField label="Email" required>
            <ElfFieldControl>
              <ElfInput v-model="email" type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" class="h-11" />
            </ElfFieldControl>
          </ElfField>
          <TurnstileWidget ref="captcha" v-model="captchaToken" />
          <p v-if="error" role="alert" class="text-sm text-destructive-text">{{ error }}</p>
        </ElfCardContent>
        <ElfCardFooter class="mt-4">
          <ElfButton type="submit" size="lg" class="h-11 w-full" :loading="busy" :disabled="!emailOk">Send reset link</ElfButton>
        </ElfCardFooter>
      </form>
    </ElfCard>
    <template #footer>
      <NuxtLink to="/login" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Back to sign in</NuxtLink>
    </template>
  </AuthShell>

  <AuthShell v-else title="Check your e-mail">
    <ElfCard class="w-full">
      <ElfCardContent class="flex flex-col gap-3 pt-6">
        <p class="leading-relaxed" role="status">If an account exists for that address, we sent a link to reset the password. It can take a minute to arrive.</p>
        <p class="text-sm leading-relaxed text-muted-foreground">The link works once and expires after a while. Nothing there? Look in the spam folder.</p>
      </ElfCardContent>
      <ElfCardFooter>
        <ElfButton as-child variant="outline" size="lg" class="h-11 w-full"><NuxtLink to="/login">Back to sign in</NuxtLink></ElfButton>
      </ElfCardFooter>
    </ElfCard>
  </AuthShell>
</template>
