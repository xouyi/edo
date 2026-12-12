<script setup lang="ts">
import { Search, X } from '@lucide/vue'

const props = defineProps<{
  counts: { all: number; unread: number; reading: number; done: number }
  tags: string[]
}>()
const query = defineModel<string>('query', { default: '' })
const status = defineModel<string>('status', { default: 'all' })
const tag = defineModel<string>('tag', { default: '' })
const items = computed(() => [
  { id: 'all', label: 'All', n: props.counts.all },
  { id: 'unread', label: 'Unread', n: props.counts.unread },
  { id: 'reading', label: 'Reading', n: props.counts.reading },
  { id: 'done', label: 'Done', n: props.counts.done },
])
const active = computed(() => !!query.value || status.value !== 'all' || !!tag.value)
function reset() {
  query.value = ''
  status.value = 'all'
  tag.value = ''
}
</script>

<template>
  <div class="flex flex-col gap-3" role="search" aria-label="Filter lessons">
    <div class="relative">
      <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <ElfInput v-model="query" type="search" aria-label="Search lessons by title" placeholder="Search by title" autocomplete="off" class="h-11 pl-9" />
    </div>
    <div class="no-scrollbar -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <ElfToggleGroup type="single" variant="outline" aria-label="Status" class="w-max" :model-value="status" @update:model-value="(v) => (status = (v as string) || 'all')">
        <ElfToggleGroupItem v-for="i in items" :key="i.id" :value="i.id" class="min-h-11 gap-1.5 px-3.5">
          {{ i.label }}<span class="text-xs tabular-nums text-muted-foreground">{{ i.n }}</span>
        </ElfToggleGroupItem>
      </ElfToggleGroup>
    </div>
    <div v-if="tags.length" class="no-scrollbar -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <ElfToggleGroup type="single" variant="outline" size="sm" aria-label="Tag" class="w-max" :model-value="tag" @update:model-value="(v) => (tag = (v as string) || '')">
        <ElfToggleGroupItem v-for="t in tags" :key="t" :value="t" class="min-h-11 md:min-h-9">{{ t }}</ElfToggleGroupItem>
      </ElfToggleGroup>
    </div>
    <ElfButton v-if="active" variant="ghost" size="sm" class="min-h-11 self-start md:min-h-8" @click="reset"><X />Clear filters</ElfButton>
  </div>
</template>
