<script setup lang="ts">
/** The same header on every page: optional eyebrow, a title, one line of description, actions on the right. */
defineProps<{ title: string; description?: string; eyebrow?: string }>()
</script>

<template>
  <header class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
    <div class="min-w-0">
      <p v-if="eyebrow" class="mb-0.5 text-sm text-muted-foreground">{{ eyebrow }}</p>
      <h1 class="text-balance text-[1.75rem] font-bold leading-tight tracking-tight md:text-4xl">{{ title }}</h1>
      <p v-if="description" class="mt-2 max-w-prose text-pretty text-muted-foreground">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="flex shrink-0 items-center gap-2"><slot /></div>
  </header>
</template>
