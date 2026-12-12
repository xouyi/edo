<script setup lang="ts">
import { useSignupOpen } from '~/composables/useSignupOpen'
const route = useRoute()
const signupOpen = useSignupOpen()
const onLogin = computed(() => route.path.replace(/\/+$/, '') === '/login')
</script>

<template>
  <div class="flex min-h-svh flex-col overflow-x-clip">
    <header class="sticky top-0 z-30 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div class="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-2 px-4 md:px-8">
        <NuxtLink to="/welcome" class="-ml-2 inline-flex min-h-11 items-center rounded-md px-2" aria-label="edo, home">
          <EdoLogo wordmark :size="24" class="text-lg" />
        </NuxtLink>
        <nav class="flex items-center gap-1" aria-label="Main">
          <NuxtLink
            to="/guide"
            class="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-foreground"
          >Guide</NuxtLink>
          <ElfButton v-if="!onLogin" as-child variant="outline" class="h-11 px-4">
            <NuxtLink to="/login">Sign in</NuxtLink>
          </ElfButton>
          <ElfThemeSwitcher variant="toggle" class="size-11" />
        </nav>
      </div>
    </header>

    <main class="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 md:px-8">
      <slot />
    </main>

    <footer class="border-t">
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between md:px-8 pb-safe">
        <EdoLogo wordmark :size="18" class="text-foreground" />
        <p class="max-w-md">{{ signupOpen ? 'Self-hosted and private. Each account sees only its own lessons.' : 'Self-hosted and private. One owner, no sign-up.' }}</p>
        <nav class="-mx-3 flex items-center" aria-label="Footer">
          <NuxtLink to="/welcome" class="inline-flex min-h-11 items-center whitespace-nowrap px-3 hover:text-foreground">Overview</NuxtLink>
          <NuxtLink to="/guide" class="inline-flex min-h-11 items-center whitespace-nowrap px-3 hover:text-foreground">Guide</NuxtLink>
          <NuxtLink v-if="!onLogin" to="/login" class="inline-flex min-h-11 items-center whitespace-nowrap px-3 hover:text-foreground">Sign in</NuxtLink>
          <template v-if="signupOpen">
            <NuxtLink to="/terms" class="inline-flex min-h-11 items-center whitespace-nowrap px-3 hover:text-foreground">Terms</NuxtLink>
            <NuxtLink to="/privacy" class="inline-flex min-h-11 items-center whitespace-nowrap px-3 hover:text-foreground">Privacy</NuxtLink>
          </template>
        </nav>
      </div>
    </footer>
  </div>
</template>
