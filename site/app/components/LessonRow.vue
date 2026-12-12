<script setup lang="ts">
import { CircleCheck, MessageSquareText, RefreshCw } from '@lucide/vue'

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
// Meta is quiet inline text: one line, cut by decision (the tags go last, so they are what gets cut).
const meta = computed(() => [
  `${props.minutes} min`,
  props.level ? (LEVEL_LABEL[props.level] ?? props.level) : '',
  props.kind ? (KIND_LABEL[props.kind] ?? props.kind) : '',
  props.version > 1 ? `v${props.version}` : '',
  ...(props.tags ?? []),
].filter(Boolean))
</script>

<template>
  <li class="relative -mx-3 flex gap-3.5 rounded-xl px-3 py-3.5 not-first:before:absolute not-first:before:inset-x-3 not-first:before:top-0 not-first:before:border-t not-first:before:border-border/70 not-first:before:content-[''] transition-colors hover:bg-accent/60 active:bg-accent motion-reduce:transition-none md:py-4" :class="dim && 'opacity-60'">
    <!-- Status at a glance: the same three shapes everywhere. -->
    <span class="mt-0.5 flex size-6 shrink-0 items-center justify-center" role="img" :aria-label="statusText">
      <RefreshCw v-if="updated" class="size-5 text-info-text" />
      <CircleCheck v-else-if="status === 'done'" class="size-5 text-success-text" />
      <ProgressRing v-else-if="status === 'reading'" :value="Math.max(scroll ?? 0, 0.08) * 100" :max="100" :size="22" :stroke="4" label="Reading progress" />
      <span v-else class="size-[1.15rem] rounded-full border-2 border-muted-foreground/40" />
    </span>
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <p v-if="project" class="truncate text-xs text-muted-foreground">{{ project }}</p>
      <h3 class="text-pretty text-base font-semibold leading-snug">
        <NuxtLink :to="to" class="rounded-sm after:absolute after:inset-0 focus-visible:outline-offset-4">{{ title }}</NuxtLink>
      </h3>
      <p v-if="summary" class="line-clamp-2 text-sm text-muted-foreground md:line-clamp-1">{{ summary }}</p>
      <p class="flex items-center gap-x-1.5 pt-0.5 text-xs text-muted-foreground">
        <ElfBadge v-if="updated" variant="info" class="shrink-0">Updated</ElfBadge>
        <ElfBadge v-else-if="status === 'reading'" variant="warning" class="shrink-0">Reading<template v-if="scroll"> · {{ Math.round(scroll * 100) }}%</template></ElfBadge>
        <span class="min-w-0 truncate">{{ meta.join(' · ') }}</span>
        <span v-if="openFeedback" class="inline-flex shrink-0 items-center gap-1" :aria-label="`${openFeedback} open feedback`"><MessageSquareText class="size-3.5" />{{ openFeedback }}</span>
        <span v-if="total" class="ml-auto shrink-0 tabular-nums">{{ total }} min in</span>
      </p>
    </div>
  </li>
</template>
