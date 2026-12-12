<script setup lang="ts">
import { passwordProblem } from '~~/shared/utils/password'
// The recovery link (/auth/confirm?type=recovery) has already verified the token on the server and set the session
// cookies; this page only asks for the new password. Without a session there is nothing to reset: ask for a new link.
definePageMeta({ layout: 'public' })
useHead({ title: 'New password · edo', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const password = ref('')
const busy = ref(false)
const error = ref('')
const ready = ref(Boolean(user.value))
const checked = ref(Boolean(user.value))

onMounted(async () => {
  if (!ready.value) {
    const { data } = await supabase.auth.getSession()
    ready.value = Boolean(data.session)
  }
  checked.value = true
  if (!ready.value) await navigateTo('/forgot?expired=1', { replace: true })
})

const problem = computed(() => (password.value ? passwordProblem(password.value) : null))

async function submit() {
  if (passwordProblem(password.value)) return
  error.value = ''
  busy.value = true
  try {
    const { error: e } = await supabase.auth.updateUser({ password: password.value })
    if (e) {
      const code = (e as { code?: string }).code
      error.value = code === 'same_password' ? 'Choose a password you have not used on this account before.' : code === 'weak_password' ? e.message : code === 'reauthentication_needed' ? 'Open the reset link from your e-mail again.' : 'Could not save the password. Try again in a moment.'
      return
    }
    // Everyone else who was signed in with the old password is signed out.
    await supabase.auth.signOut({ scope: 'others' }).catch(() => {})
    toast.success('Password changed')
    await navigateTo('/', { replace: true })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell title="Choose a new password" lead="You will be signed in with it.">
    <ElfCard v-if="checked && ready" class="w-full">
      <form novalidate @submit.prevent="submit">
        <ElfCardContent class="flex flex-col gap-4 pt-6">
          <AuthPasswordField v-model="password" label="New password" autocomplete="new-password" strength :invalid="Boolean(problem)" />
          <p v-if="error" role="alert" class="text-sm text-destructive-text">{{ error }}</p>
        </ElfCardContent>
        <ElfCardFooter class="mt-4">
          <ElfButton type="submit" size="lg" class="h-11 w-full" :loading="busy" :disabled="Boolean(passwordProblem(password))">Save password</ElfButton>
        </ElfCardFooter>
      </form>
    </ElfCard>
    <ElfCard v-else class="w-full" aria-busy="true">
      <ElfCardContent class="flex flex-col gap-3 pt-6"><ElfSkeleton class="h-11 w-full" /><ElfSkeleton class="h-4 w-2/3" /></ElfCardContent>
    </ElfCard>
  </AuthShell>
</template>
