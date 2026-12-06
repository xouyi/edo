<script setup lang="ts">
import { Clock, MessageSquareText, RefreshCw } from '@lucide/vue'

defineProps<{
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
</script>

<template>
  <ElfCard as="article" :class="['relative transition-colors hover:border-primary/50', dim && 'opacity-60']">
    <ElfCardContent class="flex flex-col gap-2 py-4">
      <div v-if="project" class="text-xs text-muted-foreground">{{ project }}</div>
      <div class="flex items-start justify-between gap-3">
        <h3 class="text-base font-semibold leading-snug">
          <NuxtLink :to="to" class="after:absolute after:inset-0 relative">{{ title }}</NuxtLink>
        </h3>
        <ElfBadge v-if="updated" variant="info" class="shrink-0"><RefreshCw class="size-3" />güncellendi</ElfBadge>
        <ElfBadge v-else-if="status === 'done'" variant="success" class="shrink-0">Bitti</ElfBadge>
        <ElfBadge v-else-if="status === 'reading'" variant="warning" class="shrink-0">
          Okunuyor<template v-if="scroll"> · %{{ Math.round(scroll * 100) }}</template>
        </ElfBadge>
      </div>
      <p v-if="summary" class="line-clamp-2 text-sm text-muted-foreground">{{ summary }}</p>
      <div class="flex flex-wrap items-center gap-1.5 text-xs">
        <ElfBadge variant="outline"><Clock class="size-3" />{{ minutes }} dk</ElfBadge>
        <ElfBadge v-if="level" variant="secondary">{{ LEVEL_LABEL[level] ?? level }}</ElfBadge>
        <ElfBadge v-if="kind" variant="secondary">{{ KIND_LABEL[kind] ?? kind }}</ElfBadge>
        <ElfBadge variant="outline">v{{ version }}</ElfBadge>
        <ElfBadge v-for="t in tags ?? []" :key="t" variant="outline">{{ t }}</ElfBadge>
        <ElfBadge v-if="openFeedback" variant="outline"><MessageSquareText class="size-3" />{{ openFeedback }}</ElfBadge>
        <span v-if="total" class="ml-auto text-muted-foreground">toplam {{ total }} dk</span>
      </div>
    </ElfCardContent>
  </ElfCard>
</template>
