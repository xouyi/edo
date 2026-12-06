<script setup lang="ts">
definePageMeta({ layout: 'public' })
useHead({ title: 'Sign in · edo', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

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
  <div class="relative mx-auto flex w-full max-w-sm flex-col gap-6 py-6 md:py-16">
    <div class="lp-glow" aria-hidden="true" />
    <div class="flex flex-col items-start gap-3">
      <EdoLogo :size="40" class="text-primary" />
      <h1 class="text-3xl font-semibold tracking-tight">Sign in to edo</h1>
      <p class="leading-relaxed text-muted-foreground">Your lessons are private. Only the owner of this site can sign in; there is no sign-up.</p>
    </div>
    <ElfCard class="w-full">
      <form @submit.prevent="submit">
        <ElfCardContent class="flex flex-col gap-4 pt-6">
          <ElfField label="Email" required>
            <ElfFieldControl>
              <ElfInput v-model="email" type="email" autocomplete="username" inputmode="email" autocapitalize="none" class="h-11" />
            </ElfFieldControl>
          </ElfField>
          <ElfField label="Password" required>
            <ElfFieldControl>
              <ElfInput v-model="password" type="password" autocomplete="current-password" class="h-11" />
            </ElfFieldControl>
          </ElfField>
          <p v-if="error" role="alert" class="text-sm text-destructive-text">{{ error }}</p>
        </ElfCardContent>
        <ElfCardFooter class="mt-4">
          <ElfButton type="submit" size="lg" class="h-11 w-full" :loading="busy" :disabled="!email || !password">Sign in</ElfButton>
        </ElfCardFooter>
      </form>
    </ElfCard>
    <p class="flex flex-wrap gap-x-1 text-sm text-muted-foreground">
      New to edo?
      <NuxtLink to="/guide" class="text-primary underline underline-offset-4">How it works</NuxtLink>
      <span aria-hidden="true">·</span>
      <NuxtLink to="/welcome" class="text-primary underline underline-offset-4">Back to the overview</NuxtLink>
    </p>
  </div>
</template>
