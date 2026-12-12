<script setup lang="ts">
import { Bookmark, ChevronRight, Check, FilePlus2, Globe, Undo2 } from '@lucide/vue'
import type { LiveActivity } from '~/composables/useChat'

// What the tutor did while answering: calm inline lines while a tool runs, a collapsed "Used: ..." line afterwards,
// and a chip with Undo for anything it saved for the coding agent. The chips come from the real tool results.
const props = defineProps<{ entries: LiveActivity[] }>()
const emit = defineEmits<{ undo: [entry: LiveActivity] }>()

const open = ref(false)
const busy = ref<string | null>(null)

const running = computed(() => props.entries.filter((e) => e.running))
const chips = computed(() => props.entries.filter((e) => !e.running && e.ui?.kind === 'note' && e.ok !== false))
const quiet = computed(() => props.entries.filter((e) => !e.running && !(e.ui?.kind === 'note' && e.ok !== false) && e.ui?.kind !== 'quiz' && e.tool !== 'suggest_video'))

const SHORT: Record<string, string> = { search_lessons: 'search', read_lesson: 'read', save_note: 'note', request_lesson: 'request', quiz_me: 'quiz', web_search: 'web', find_videos: 'videos' }
const usedLine = computed(() => [...new Set(quiet.value.map((e) => SHORT[e.tool] ?? e.tool))].join(', '))

async function undo(e: LiveActivity) {
  busy.value = e.id
  try { emit('undo', e) } finally { setTimeout(() => (busy.value = null), 400) }
}
</script>

<template>
  <div v-if="entries.length" class="flex flex-col gap-1.5">
    <p v-for="e in running" :key="e.id" class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <ElfSpinner size="sm" />
      <span class="min-w-0 truncate">{{ e.label }}</span>
    </p>

    <div v-if="quiet.length && !running.length">
      <button
        type="button"
        class="-ml-1 flex min-h-8 items-center gap-1 rounded-md px-1 pointer-coarse:min-h-11 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        :aria-expanded="open"
        @click="open = !open"
      >
        <ChevronRight class="size-3.5 motion-safe:transition-transform" :class="open && 'rotate-90'" aria-hidden="true" />
        Used: {{ usedLine }}
      </button>
      <ul v-if="open" class="mb-1 ml-1 mt-1 flex flex-col gap-1.5 border-l pl-3 text-xs text-muted-foreground">
        <li v-for="e in quiet" :key="e.id" class="flex flex-col gap-0.5">
          <span class="flex items-center gap-1.5">
            <Globe v-if="e.tool === 'web_search'" class="size-3 shrink-0" aria-hidden="true" />
            <Check v-else class="size-3 shrink-0" aria-hidden="true" />
            <span class="min-w-0">{{ e.summary || e.label }}</span>
          </span>
          <span v-if="e.ui?.kind === 'lessons'" class="flex flex-col gap-0.5 pl-4.5">
            <NuxtLink v-for="l in e.ui.items" :key="l.project + l.lesson" :to="`/projects/${l.project}/${l.lesson}`" class="min-w-0 truncate py-3.5 text-primary underline-offset-2 hover:underline">{{ l.title }}</NuxtLink>
          </span>
          <span v-if="e.sources?.length" class="flex flex-col gap-0.5 pl-4.5">
            <a v-for="s in e.sources" :key="s.url" :href="s.url" target="_blank" rel="noopener noreferrer" class="min-w-0 truncate py-3.5 text-primary underline-offset-2 hover:underline">{{ s.title }}</a>
          </span>
        </li>
      </ul>
    </div>

    <div
      v-for="e in chips"
      :key="e.id"
      class="flex items-start gap-2 rounded-lg border bg-muted/40 py-1 pl-2.5 pr-1 text-sm"
      :class="e.undone && 'opacity-70'"
    >
      <component :is="e.ui?.kind === 'note' && e.ui.request ? FilePlus2 : Bookmark" class="mt-2.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      <p class="min-w-0 flex-1 py-2 leading-snug" :class="e.undone && 'line-through'">
        <span class="text-muted-foreground">{{ e.undone ? 'Undone' : e.ui?.kind === 'note' && e.ui.request ? 'Requested from your agent' : 'Saved for your agent' }}:</span>
        {{ e.ui?.kind === 'note' ? e.ui.text : '' }}
      </p>
      <ElfButton v-if="!e.undone" variant="ghost" size="sm" class="min-h-11 shrink-0" :loading="busy === e.id" @click="undo(e)"><Undo2 />Undo</ElfButton>
    </div>
  </div>
</template>
