<script setup lang="ts">
import { ArrowRight, Check, CircleHelp, Lightbulb, RefreshCw } from '@lucide/vue'

defineProps<{
  finished: boolean
  hasUpdate: boolean
  busy: boolean
  hasQuiz: boolean
  hidden: boolean
  next: string | null
  /** Reading an older version: the main action is to go to the latest one, not to mark this one done. */
  isLatest?: boolean
}>()
const emit = defineEmits<{ quiz: []; ask: []; finish: []; latest: [] }>()
</script>

<template>
  <nav
    aria-label="Lesson actions"
    class="chrome-slide pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-3 pt-2 backdrop-blur md:hidden"
    :class="hidden && 'translate-y-full'"
    :inert="hidden || undefined"
  >
    <div class="mx-auto grid max-w-md grid-cols-[1fr_1fr_1.5fr] gap-2">
      <ElfButton v-if="hasQuiz" variant="secondary" class="h-12 flex-col gap-0 text-xs" @click="emit('quiz')"><Lightbulb class="size-5" />Quiz</ElfButton>
      <span v-else />
      <ElfButton variant="secondary" class="h-12 flex-col gap-0 text-xs" @click="emit('ask')"><CircleHelp class="size-5" />Ask</ElfButton>
      <ElfButton v-if="isLatest === false" class="h-12" @click="emit('latest')"><RefreshCw />Latest version</ElfButton>
      <ElfButton v-else-if="!finished" class="h-12" :loading="busy" @click="emit('finish')"><Check />{{ hasUpdate ? 'I read it' : 'Mark as done' }}</ElfButton>
      <ElfButton v-else-if="next" as-child class="h-12"><NuxtLink :to="next">Next lesson<ArrowRight /></NuxtLink></ElfButton>
      <ElfButton v-else variant="outline" class="h-12" disabled><Check />Done</ElfButton>
    </div>
  </nav>
</template>
