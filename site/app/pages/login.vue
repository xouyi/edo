<script setup lang="ts">
definePageMeta({ layout: 'login' })
useHead({ title: 'Sign in · edo' })

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const route = useRoute()

const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref('')

// Sent here by the server or the API guard: the account is not allowed to use this site.
const denied = route.query.denied === '1'
onMounted(async () => {
  if (denied) {
    await supabase.auth.signOut().catch(() => {})
    error.value = 'This account is not allowed to use this site.'
  } else if (user.value) {
    await navigateTo('/')
  }
})

async function submit() {
  error.value = ''
  busy.value = true
  try {
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.value.trim(), password: password.value })
    if (e) {
      error.value = 'Wrong email or password.'
      return
    }
    // The allow-list lives on the server: ask it before entering.
    try {
      await $fetch('/api/app/me')
    } catch {
      await supabase.auth.signOut().catch(() => {})
      error.value = 'This account is not allowed to use this site.'
      return
    }
    await navigateTo('/', { replace: true })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <ElfCard class="w-full max-w-sm">
    <form @submit.prevent="submit">
      <ElfCardHeader>
        <ElfCardTitle as="h1" class="text-xl">edo</ElfCardTitle>
        <ElfCardDescription>Sign in to continue.</ElfCardDescription>
      </ElfCardHeader>
      <ElfCardContent class="mt-4 flex flex-col gap-4">
        <ElfField label="Email" required>
          <ElfFieldControl>
            <ElfInput v-model="email" type="email" autocomplete="username" inputmode="email" autocapitalize="none" />
          </ElfFieldControl>
        </ElfField>
        <ElfField label="Password" required>
          <ElfFieldControl>
            <ElfInput v-model="password" type="password" autocomplete="current-password" />
          </ElfFieldControl>
        </ElfField>
        <p v-if="error" role="alert" class="text-sm text-destructive-text">{{ error }}</p>
      </ElfCardContent>
      <ElfCardFooter class="mt-4 flex-col gap-3">
        <ElfButton type="submit" class="w-full" :loading="busy" :disabled="!email || !password">Sign in</ElfButton>
        <NuxtLink to="/guide" class="text-sm text-primary underline underline-offset-4">How edo works</NuxtLink>
      </ElfCardFooter>
    </form>
  </ElfCard>
</template>
