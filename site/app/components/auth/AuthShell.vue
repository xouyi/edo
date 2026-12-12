<script setup lang="ts">
// The frame every auth page shares (same look as /login): glow, logo, heading, a short lead, then the card.
defineProps<{ title: string; lead?: string }>()
</script>

<template>
  <div class="relative mx-auto flex w-full max-w-sm flex-col gap-6 py-4 md:py-16">
    <div class="lp-glow" aria-hidden="true" />
    <div class="flex flex-col items-start gap-3">
      <!-- On phones the header already shows the logo: the form gets the space instead. -->
      <div class="hidden sm:block"><EdoLogo :size="40" class="text-primary" /></div>
      <h1 class="text-balance text-3xl font-semibold tracking-tight">{{ title }}</h1>
      <p v-if="lead" class="leading-relaxed text-muted-foreground">{{ lead }}</p>
    </div>
    <slot />
    <div v-if="$slots.footer" class="flex flex-col gap-1 text-sm text-muted-foreground"><slot name="footer" /></div>
  </div>
</template>
