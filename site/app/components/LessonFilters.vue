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
// Many tags would push the list off the screen: show the first few, the rest on request (a selected tag is always shown).
// On a phone the tags are one row that scrolls sideways (faded at the edge), so they never push the list down.
const viewport = useViewport()
const TAG_LIMIT = 8
const allTags = ref(false)
const limited = computed(() => viewport.value !== 'phone' && props.tags.length > TAG_LIMIT)
const visibleTags = computed(() => {
  if (allTags.value || !limited.value) return props.tags
  const head = props.tags.slice(0, TAG_LIMIT)
  return tag.value && !head.includes(tag.value) ? [...head, tag.value] : head
})
function reset() {
  query.value = ''
  status.value = 'all'
  tag.value = ''
}
</script>

<template>
  <div class="flex flex-col gap-3" role="search" aria-label="Filter lessons">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ElfToggleGroup type="single" variant="outline" aria-label="Status" class="w-max" :model-value="status" @update:model-value="(v) => (status = (v as string) || 'all')">
          <ElfToggleGroupItem v-for="i in items" :key="i.id" :value="i.id" class="min-h-10 pointer-coarse:min-h-11 gap-1.5 px-3.5 ">
            {{ i.label }}<span class="text-xs tabular-nums text-muted-foreground">{{ i.n }}</span>
          </ElfToggleGroupItem>
        </ElfToggleGroup>
      </div>
      <div class="relative sm:w-64">
        <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <ElfInput v-model="query" type="search" aria-label="Search lessons by title" placeholder="Search by title" autocomplete="off" class="h-10 pl-9 pointer-coarse:h-11" />
      </div>
    </div>
    <div v-if="tags.length" class="no-scrollbar -mx-4 flex items-center gap-x-1 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] md:mx-0 md:flex-wrap md:gap-y-0.5 md:overflow-visible md:px-0 md:[mask-image:none]" role="group" aria-label="Tag">
      <span class="mr-1 shrink-0 text-xs text-muted-foreground">Tags</span>
      <button
        v-for="t in visibleTags"
        :key="t"
        type="button"
        :aria-pressed="tag === t"
        class="inline-flex min-h-8 pointer-coarse:min-h-11 shrink-0 items-center rounded-full px-3 text-sm transition-colors md:px-2.5"
        :class="tag === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'"
        @click="tag = tag === t ? '' : t"
      >{{ t }}</button>
      <button v-if="limited" type="button" class="inline-flex min-h-8 pointer-coarse:min-h-11 items-center rounded-full px-2.5 text-sm text-primary hover:bg-accent" @click="allTags = !allTags">{{ allTags ? 'Fewer' : `+${tags.length - TAG_LIMIT} more` }}</button>
      <ElfButton v-if="active" variant="ghost" size="sm" class="min-h-8 pointer-coarse:min-h-11 shrink-0 md:ml-auto " @click="reset"><X />Clear</ElfButton>
    </div>
    <ElfButton v-else-if="active" variant="ghost" size="sm" class="min-h-8 pointer-coarse:min-h-11 self-start " @click="reset"><X />Clear filters</ElfButton>
  </div>
</template>
