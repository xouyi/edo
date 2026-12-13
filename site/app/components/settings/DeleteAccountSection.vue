<script setup lang="ts">
import { Trash2 } from '@lucide/vue'

// Settings -> Delete account: removes the account and everything it stored on the site. The password is asked again.
const supabase = useSupabaseClient()
const open = ref(false)
const password = ref('')
const busy = ref(false)
const error = ref('')
// The password is checked by signing in again, which Supabase guards with the bot check when it is switched on.
const siteKey = useTurnstileSiteKey()
const captchaToken = ref('')
const captcha = ref<{ reset: () => void }>()
const ready = computed(() => Boolean(password.value) && (!siteKey.value || Boolean(captchaToken.value)))

watch(open, (o) => { if (!o) { password.value = ''; error.value = '' } })

async function remove() {
  if (!ready.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await api('/api/app/account', { method: 'DELETE', body: { password: password.value, captchaToken: captchaToken.value || undefined } })
    // The server has cleared the cookies; this drops the browser's own copy of the session.
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    await navigateTo('/welcome', { replace: true })
  } catch (e) {
    error.value = errorMessage(e, 'Could not delete the account. Try again in a moment.')
  } finally {
    captcha.value?.reset() // a token works once
    busy.value = false
  }
}
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="delete-h">
    <div>
      <h2 id="delete-h" class="text-lg font-semibold">Delete account</h2>
      <p class="text-sm text-muted-foreground">
        Deletes your account and everything it stored here: lessons, progress, chats, API keys and your saved Claude key.
        This cannot be undone. Your lessons still exist in your own project folders (<code>.edo/</code>).
      </p>
    </div>
    <div><ElfButton variant="destructive" size="lg" class="min-h-11" @click="open = true"><Trash2 />Delete my account</ElfButton></div>

    <ElfAlertDialog v-model:open="open">
      <ElfAlertDialogContent>
        <form class="flex flex-col gap-4" novalidate @submit.prevent="remove">
          <ElfAlertDialogHeader>
            <ElfAlertDialogTitle>Delete your account?</ElfAlertDialogTitle>
            <ElfAlertDialogDescription>
              Your lessons, progress, chats, API keys and saved Claude key are deleted for good. Type your password to confirm.
            </ElfAlertDialogDescription>
          </ElfAlertDialogHeader>
          <AuthPasswordField v-model="password" label="Password" autocomplete="current-password" :invalid="Boolean(error)" />
          <TurnstileWidget ref="captcha" v-model="captchaToken" />
          <p v-if="error" role="alert" class="text-sm text-destructive-text">{{ error }}</p>
          <ElfAlertDialogFooter>
            <ElfAlertDialogCancel type="button">Cancel</ElfAlertDialogCancel>
            <ElfButton type="submit" variant="destructive" class="min-h-11" :loading="busy" :disabled="!ready">Delete my account</ElfButton>
          </ElfAlertDialogFooter>
        </form>
      </ElfAlertDialogContent>
    </ElfAlertDialog>
  </section>
</template>
