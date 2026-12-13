<script setup lang="ts">
import { useSignupOpen } from '~/composables/useSignupOpen'
import { normalizeEmail, passwordProblem } from '~~/shared/utils/password'
// Exists only when the server runs with EDO_SIGNUP=open: the server answers 404 otherwise (server/middleware/auth.ts),
// and this page refuses to render as a second line of defence.
definePageMeta({ layout: 'public' })
useHead({ title: 'Create an account · edo', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
if (!useSignupOpen().value) throw createError({ statusCode: 404, statusMessage: 'This page does not exist.', fatal: true })

const email = ref('')
const password = ref('')
const agree = ref(false)
const busy = ref(false)
const error = ref('')
const exists = ref(false)
const sent = ref(false)
const siteKey = useTurnstileSiteKey()
const captchaToken = ref('')
const captcha = ref<{ reset: () => void }>()
const resendToken = ref('')
const resendWidget = ref<{ reset: () => void }>()

const cleanEmail = computed(() => email.value.trim())
const emailOk = computed(() => normalizeEmail(cleanEmail.value) !== null)
const pwProblem = computed(() => (password.value ? passwordProblem(password.value) : null))
const canSubmit = computed(() => emailOk.value && !passwordProblem(password.value) && agree.value && (!siteKey.value || Boolean(captchaToken.value)))

async function submit() {
  if (!canSubmit.value) return
  error.value = ''
  exists.value = false
  busy.value = true
  try {
    await $fetch('/api/public/auth/signup', { method: 'POST', body: { email: cleanEmail.value, password: password.value, agree: agree.value, captchaToken: captchaToken.value || undefined } })
    sent.value = true
    password.value = ''
  } catch (e) {
    error.value = errorMessage(e, 'Could not create the account. Try again in a moment.')
    exists.value = (e as { data?: { data?: { code?: string } } }).data?.data?.code === 'exists'
  } finally {
    busy.value = false
    captcha.value?.reset() // a token works once
  }
}

// "Check your e-mail": resend, with a short pause between sends (Supabase has its own, stricter limit and its error is shown as it is).
const resending = ref(false)
const resendMsg = ref('')
const resendErr = ref('')
const cooldown = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
async function resend() {
  resendMsg.value = ''
  resendErr.value = ''
  resending.value = true
  try {
    await $fetch('/api/public/auth/resend', { method: 'POST', body: { email: cleanEmail.value, captchaToken: resendToken.value || undefined } })
    resendMsg.value = 'Sent again. It can take a minute to arrive.'
    cooldown.value = 60
    clearInterval(timer)
    timer = setInterval(() => { if (--cooldown.value <= 0) clearInterval(timer) }, 1000)
  } catch (e) {
    resendErr.value = errorMessage(e, 'Could not send the e-mail. Try again in a moment.')
  } finally {
    resending.value = false
    resendWidget.value?.reset()
  }
}
onBeforeUnmount(() => clearInterval(timer))
function back() {
  sent.value = false
  resendMsg.value = ''
  resendErr.value = ''
}
</script>

<template>
  <AuthShell v-if="!sent" title="Create your account" lead="Lessons about your own code, private to you.">
    <ElfCard class="w-full">
      <form novalidate @submit.prevent="submit">
        <ElfCardContent class="flex flex-col gap-4 pt-6">
          <ElfField label="Email" required>
            <ElfFieldControl>
              <ElfInput v-model="email" type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" class="h-11" />
            </ElfFieldControl>
          </ElfField>
          <AuthPasswordField v-model="password" autocomplete="new-password" strength :invalid="Boolean(pwProblem)" />
          <label class="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-relaxed" for="agree">
            <ElfCheckbox id="agree" v-model="agree" class="mt-1 shrink-0" />
            <span>
              I agree to the
              <NuxtLink to="/terms" target="_blank" rel="noopener" class="text-primary underline underline-offset-4" @click.stop>Terms</NuxtLink>
              and have read the
              <NuxtLink to="/privacy" target="_blank" rel="noopener" class="text-primary underline underline-offset-4" @click.stop>Privacy notice</NuxtLink>.
            </span>
          </label>
          <TurnstileWidget ref="captcha" v-model="captchaToken" />
          <div v-if="error" role="alert" class="flex flex-col gap-1 text-sm text-destructive-text">
            <p>{{ error }}</p>
            <p v-if="exists" class="flex flex-wrap gap-x-3 text-foreground">
              <NuxtLink to="/login" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Sign in</NuxtLink>
              <NuxtLink to="/forgot" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Reset password</NuxtLink>
            </p>
          </div>
        </ElfCardContent>
        <ElfCardFooter class="mt-4">
          <ElfButton type="submit" size="lg" class="h-11 w-full" :loading="busy" :disabled="!canSubmit">Create account</ElfButton>
        </ElfCardFooter>
      </form>
    </ElfCard>
    <template #footer>
      <p class="flex flex-wrap items-center gap-x-1">
        Already have an account?
        <NuxtLink to="/login" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Sign in</NuxtLink>
      </p>
    </template>
  </AuthShell>

  <AuthShell v-else title="Check your e-mail">
    <ElfCard class="w-full">
      <ElfCardContent class="flex flex-col gap-4 pt-6">
        <p class="leading-relaxed">
          We sent a confirmation link to <strong class="break-all">{{ cleanEmail }}</strong>. Open it to finish creating your account; you will be signed in.
        </p>
        <p class="text-sm leading-relaxed text-muted-foreground">
          Nothing there? Look in the spam folder, and check the address. Some mail programs open links in advance, which uses them up: if
          the link says it has expired, ask for a new one.
        </p>
        <TurnstileWidget ref="resendWidget" v-model="resendToken" />
        <p v-if="resendMsg" role="status" class="text-sm">{{ resendMsg }}</p>
        <p v-if="resendErr" role="alert" class="text-sm text-destructive-text">{{ resendErr }}</p>
      </ElfCardContent>
      <ElfCardFooter class="flex flex-col items-stretch gap-2">
        <ElfButton type="button" variant="outline" size="lg" class="h-11 w-full" :loading="resending" :disabled="cooldown > 0 || (Boolean(siteKey) && !resendToken)" @click="resend">
          {{ cooldown > 0 ? `Send again in ${cooldown}s` : 'Send the e-mail again' }}
        </ElfButton>
        <ElfButton type="button" variant="ghost" class="min-h-11 w-full" @click="back">Use a different address</ElfButton>
      </ElfCardFooter>
    </ElfCard>
  </AuthShell>
</template>
