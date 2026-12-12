<script setup lang="ts">
import { Quote, X } from '@lucide/vue'

// A quoted lesson passage: in the composer (removable) and above a sent message (tap to jump to it in the lesson).
defineProps<{ text: string; removable?: boolean; compact?: boolean }>()
defineEmits<{ jump: []; remove: [] }>()
</script>

<template>
  <div class="flex min-w-0 items-stretch overflow-hidden rounded-lg border bg-muted/40 text-left" :class="compact ? 'max-w-full' : 'w-full'">
    <button
      type="button"
      class="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left transition-colors hover:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      :aria-label="`Show this passage in the lesson: ${text.slice(0, 80)}`"
      @click="$emit('jump')"
    >
      <Quote class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span class="line-clamp-2 min-w-0 text-xs leading-snug text-muted-foreground">{{ text }}</span>
    </button>
    <button
      v-if="removable"
      type="button"
      class="flex size-11 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      aria-label="Remove this quote"
      @click="$emit('remove')"
    >
      <X class="size-4" aria-hidden="true" />
    </button>
  </div>
</template>
