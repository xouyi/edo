<template>
  <div class="min-h-svh">
    <header class="sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b bg-background/90 px-4 backdrop-blur">
      <NuxtLink to="/guide" class="flex items-center gap-2 font-semibold">
        <span class="flex size-7 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">e</span>
        edo
      </NuxtLink>
      <NuxtLink to="/login" class="text-sm text-primary underline underline-offset-4">Sign in</NuxtLink>
    </header>
    <main class="mx-auto w-full max-w-6xl px-4 pb-16 pt-4 md:px-8">
      <slot />
    </main>
  </div>
</template>
