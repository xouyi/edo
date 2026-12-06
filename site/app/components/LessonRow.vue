<script setup lang="ts">
import { CircleCheck, Clock, MessageSquareText, RefreshCw } from '@lucide/vue'

const props = defineProps<{
  to: string
  title: string
  summary?: string
  minutes: number
  level?: string
  kind?: string
  tags?: string[]
  version: number
  status: 'unread' | 'reading' | 'done'
  updated?: boolean
  scroll?: number
  openFeedback?: number
  project?: string
  /** Running total of minutes in the queue, shown when set. */
  total?: number
  dim?: boolean
}>()
const statusText = computed(() => (props.updated ? 'Updated since you finished it' : props.status === 'done' ? 'Done' : props.status === 'reading' ? `Reading, ${Math.round((props.scroll ?? 0) * 100)}% read` : 'Unread'))
</script>

<template>
  <ElfCard as="article" :class="['relative h-full transition-[colors,transform] hover:border-primary/50 active:scale-[0.99] motion-reduce:transition-none', dim && 'opacity-60']">
    <ElfCardContent class="flex gap-3 py-4">
      <!-- Status at a glance: the same three shapes everywhere. -->
      <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center" role="img" :aria-label="statusText">
        <RefreshCw v-if="updated" class="size-5 text-info-text" />
        <CircleCheck v-else-if="status === 'done'" class="size-6 text-success-text" />
        <ProgressRing v-else-if="status === 'reading'" :value="Math.max(scroll ?? 0, 0.08) * 100" :max="100" :size="24" :stroke="4" label="Reading progress" />
        <span v-else class="size-5 rounded-full border-2 border-muted-foreground/50" />
      </span>
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <div v-if="project" class="text-xs text-muted-foreground">{{ project }}</div>
        <h3 class="text-base font-semibold leading-snug">
          <NuxtLink :to="to" class="after:absolute after:inset-0">{{ title }}</NuxtLink>
        </h3>
        <p v-if="summary" class="line-clamp-2 text-sm text-muted-foreground">{{ summary }}</p>
        <div class="flex flex-wrap items-center gap-1.5 text-xs">
          <ElfBadge v-if="updated" variant="info">Updated</ElfBadge>
          <ElfBadge v-else-if="status === 'reading'" variant="warning">Reading<template v-if="scroll"> · {{ Math.round(scroll * 100) }}%</template></ElfBadge>
          <ElfBadge v-else-if="status === 'done'" variant="success">Done</ElfBadge>
          <ElfBadge variant="outline"><Clock class="size-3" />{{ minutes }} min</ElfBadge>
          <ElfBadge v-if="level" variant="secondary">{{ LEVEL_LABEL[level] ?? level }}</ElfBadge>
          <ElfBadge v-if="kind" variant="secondary">{{ KIND_LABEL[kind] ?? kind }}</ElfBadge>
          <ElfBadge variant="outline">v{{ version }}</ElfBadge>
          <ElfBadge v-for="t in tags ?? []" :key="t" variant="outline">{{ t }}</ElfBadge>
          <ElfBadge v-if="openFeedback" variant="outline" :aria-label="`${openFeedback} open feedback`"><MessageSquareText class="size-3" />{{ openFeedback }}</ElfBadge>
          <span v-if="total" class="ml-auto text-muted-foreground">{{ total }} min total</span>
        </div>
      </div>
    </ElfCardContent>
  </ElfCard>
</template>
