<script setup lang="ts">
// The edo mark: a lowercase "e" whose open end turns into an arrow, so the letter reads as the learning loop.
// Drawn with currentColor, so it follows the text colour of whatever it sits in (and every theme).
withDefaults(defineProps<{ wordmark?: boolean; size?: number | string }>(), { wordmark: false, size: 24 })
</script>

<template>
  <span class="inline-flex items-center gap-2 font-semibold tracking-tight" :aria-label="wordmark ? undefined : 'edo'" :role="wordmark ? undefined : 'img'">
    <svg
      viewBox="0 0 24 24"
      :width="size"
      :height="size"
      fill="none"
      stroke="currentColor"
      stroke-width="2.4"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
      class="shrink-0"
    >
      <path d="M4 12H20A8 8 0 1 0 17.66 17.66" />
      <path d="M13.7 18L17.66 17.66L17.3 21.6" />
    </svg>
    <span v-if="wordmark" class="text-[1.05em] leading-none">edo</span>
  </span>
</template>
