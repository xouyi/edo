<script setup lang="ts">
import { passwordProblem } from '~~/shared/utils/password'
import { CAPTCHA_FAILED_MESSAGE, isCaptchaError } from '~~/shared/utils/captcha'
import { LogOut } from '@lucide/vue'

// Settings -> Account: who is signed in, change password (the current password is asked again), sign out everywhere.
const props = defineProps<{ email?: string }>()
const supabase = useSupabaseClient()

const current = ref('')
const next = ref('')
const busy = ref(false)
const error = ref('')
const done = ref(false)
const siteKey = useTurnstileSiteKey()
const captchaToken = ref('')
const captcha = ref<{ reset: () => void }>()
const problem = computed(() => (next.value ? passwordProblem(next.value) : null))
const canSave = computed(() => Boolean(current.value) && !passwordProblem(next.value) && next.value !== current.value && (!siteKey.value || Boolean(captchaToken.value)))

async function changePassword() {
  if (!canSave.value || !props.email) return
  error.value = ''
  done.value = false
  busy.value = true
  try {
    // Re-authenticate first: a stolen session alone must not be enough to take the account over.
    const re = await supabase.auth.signInWithPassword({ email: props.email, password: current.value, options: { captchaToken: captchaToken.value || undefined } })
    if (re.error) {
      error.value = isCaptchaError(re.error as { code?: string }) ? CAPTCHA_FAILED_MESSAGE : (re.error as { status?: number }).status === 429 ? 'Too many attempts. Try again in a few minutes.' : 'The current password is wrong.'
      return
    }
    const { error: e } = await supabase.auth.updateUser({ password: next.value })
    if (e) {
      const code = (e as { code?: string }).code
      error.value = code === 'same_password' ? 'The new password must be different from the current one.' : code === 'weak_password' ? e.message : 'Could not save the new password. Try again in a moment.'
      return
    }
    await supabase.auth.signOut({ scope: 'others' }).catch(() => {})
    current.value = ''
    next.value = ''
    done.value = true
    toast.success('Password changed', { description: 'Other devices were signed out.' })
  } finally {
    busy.value = false
    captcha.value?.reset() // a token works once
  }
}

const confirmOpen = ref(false)
const signingOut = ref(false)
async function signOutEverywhere() {
  signingOut.value = true
  try {
    await supabase.auth.signOut({ scope: 'global' })
  } finally {
    signingOut.value = false
  }
  await navigateTo('/login', { replace: true })
}
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="account-h">
    <div>
      <h2 id="account-h" class="text-lg font-semibold">Account</h2>
      <p class="text-sm text-muted-foreground">Signed in as <strong class="break-all text-foreground">{{ email ?? '…' }}</strong>.</p>
    </div>

    <form class="flex max-w-md flex-col gap-4" novalidate @submit.prevent="changePassword">
      <h3 class="font-medium">Change password</h3>
      <AuthPasswordField v-model="current" label="Current password" autocomplete="current-password" />
      <AuthPasswordField v-model="next" label="New password" autocomplete="new-password" strength :invalid="Boolean(problem)" />
      <TurnstileWidget ref="captcha" v-model="captchaToken" />
      <p v-if="error" role="alert" class="text-sm text-destructive-text">{{ error }}</p>
      <p v-if="done" role="status" class="text-sm text-muted-foreground">Password changed. Other devices were signed out.</p>
      <div><ElfButton type="submit" size="lg" class="min-h-11" :loading="busy" :disabled="!canSave">Change password</ElfButton></div>
    </form>

    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y py-3">
      <div>
        <p class="font-medium">Sign out everywhere</p>
        <p class="text-sm text-muted-foreground">Ends the session on every device, this one included.</p>
      </div>
      <ElfButton variant="outline" class="min-h-11" @click="confirmOpen = true"><LogOut />Sign out everywhere</ElfButton>
    </div>

    <ElfAlertDialog v-model:open="confirmOpen">
      <ElfAlertDialogContent>
        <ElfAlertDialogHeader>
          <ElfAlertDialogTitle>Sign out everywhere?</ElfAlertDialogTitle>
          <ElfAlertDialogDescription>Every device, including this one, will have to sign in again.</ElfAlertDialogDescription>
        </ElfAlertDialogHeader>
        <ElfAlertDialogFooter>
          <ElfAlertDialogCancel>Cancel</ElfAlertDialogCancel>
          <ElfAlertDialogAction :disabled="signingOut" @click="signOutEverywhere">Sign out everywhere</ElfAlertDialogAction>
        </ElfAlertDialogFooter>
      </ElfAlertDialogContent>
    </ElfAlertDialog>
  </section>
</template>
