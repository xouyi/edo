<script setup lang="ts">
import { BookmarkPlus, Check, Copy, RotateCcw, Sparkles, Undo2 } from '@lucide/vue'
import type { ChatMsg, LiveActivity } from '~/composables/useChat'

const props = defineProps<{ msg: ChatMsg; base: string; isLast: boolean; sending: boolean }>()
const emit = defineEmits<{
  jump: [quote: string]
  image: [url: string]
  retry: []
  copy: []
  agent: []
  suggest: [url: string]
  undoAgent: []
  undo: [entry: LiveActivity]
}>()

const saved = computed(() => !props.msg.id.startsWith('tmp-') && !props.msg.id.startsWith('live-'))
const streaming = computed(() => props.msg.state === 'streaming')
const quizzes = computed(() => props.msg.activity.filter((a) => a.ui?.kind === 'quiz'))
const sources = computed(() => {
  const seen = new Set<string>()
  return props.msg.activity.flatMap((a) => a.sources ?? []).filter((s) => !seen.has(s.url) && !!seen.add(s.url))
})
/** Videos the server verified (the only ones shown), and which of them the learner already suggested. */
const videos = computed(() => props.msg.activity.flatMap((a) => (a.ui?.kind === 'videos' ? a.ui.items : [])))
const suggested = (url: string) => props.msg.activity.some((a) => a.videoUrl === url && !a.undone)
const suggesting = ref<string | null>(null)
async function suggest(url: string) {
  suggesting.value = url
  emit('suggest', url)
  setTimeout(() => (suggesting.value = null), 900)
}
const imageUrls = computed(() => props.msg.localImages?.length ? props.msg.localImages : props.msg.images.map((i) => `${props.base}/image/${i.key}`))

/** Links in tutor answers: #passage jumps to the quoted text in the lesson, /projects/... opens another lesson in the app. */
function onLink(e: MouseEvent) {
  const a = (e.target as Element).closest('a')
  if (!a) return
  const href = a.getAttribute('href') ?? ''
  if (href === '#passage') {
    e.preventDefault()
    emit('jump', a.textContent ?? '')
  } else if (/^\/projects\/[a-z0-9-]+\/[a-z0-9-]+$/.test(href) && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
    e.preventDefault()
    void navigateTo(href)
  } else if (/^https?:\/\//.test(href)) {
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
  }
}
</script>

<template>
  <!-- The learner: a quiet block on the right, quotes and images above the words. -->
  <div v-if="msg.role === 'user'" class="flex flex-col items-end gap-1.5">
    <div v-if="msg.quotes.length" class="flex w-full max-w-[92%] flex-col items-end gap-1.5">
      <ChatQuote v-for="(q, i) in msg.quotes" :key="i" compact :text="q" @jump="emit('jump', q)" />
    </div>
    <div v-if="imageUrls.length" class="flex max-w-[92%] flex-wrap justify-end gap-1.5">
      <button v-for="u in imageUrls" :key="u" type="button" class="block size-20 overflow-hidden rounded-lg border bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" aria-label="View attached image" @click="emit('image', u)">
        <img :src="u" alt="Attached image" class="size-full object-cover" loading="lazy">
      </button>
    </div>
    <p v-if="msg.content" class="max-w-[92%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-muted px-3.5 py-2 text-sm leading-relaxed">{{ msg.content }}</p>
  </div>

  <!-- The tutor: no bubble, the text uses the full width. -->
  <div v-else class="flex gap-2.5">
    <span class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true"><Sparkles class="size-3.5" /></span>
    <div class="flex min-w-0 flex-1 flex-col gap-2">
      <ChatActivity :entries="msg.activity" @undo="(e) => emit('undo', e)" />

      <div v-if="msg.content" class="chat-md min-w-0 text-sm leading-relaxed" @click="onLink">
        <ClientOnly><ElfMarkdown :source="msg.content" code-block /><template #fallback><p class="whitespace-pre-wrap">{{ msg.content }}</p></template></ClientOnly>
      </div>
      <p v-else-if="streaming && !msg.activity.some((a) => a.running)" class="flex items-center gap-2 text-sm text-muted-foreground" role="status"><ElfSpinner size="sm" />Thinking…</p>
      <ChatQuiz v-for="q in quizzes" :key="q.id" :base="base" :question="(q.ui as any).question" />
      <div v-if="videos.length && !streaming" class="grid gap-3" role="list" aria-label="Videos">
        <YoutubeEmbed v-for="v in videos" :key="v.url" role="listitem" :url="v.url" :title="v.title" :channel="v.channel" :why="v.why">
          <template #actions>
            <ElfButton v-if="saved && !suggested(v.url)" variant="ghost" size="sm" class="min-h-11 text-muted-foreground" :loading="suggesting === v.url" @click="suggest(v.url)"><BookmarkPlus />Suggest for this lesson</ElfButton>
            <span v-else-if="suggested(v.url)" class="inline-flex min-h-11 items-center gap-1.5 px-2 text-xs text-muted-foreground"><Check class="size-3.5" aria-hidden="true" />Suggested</span>
          </template>
        </YoutubeEmbed>
      </div>
      <p v-if="msg.state === 'stopped'" class="text-xs text-muted-foreground">Stopped.</p>

      <div v-if="sources.length && !streaming" class="flex flex-col gap-1">
        <p class="text-xs text-muted-foreground">Sources from the web</p>
        <ul class="flex flex-wrap gap-1.5 text-xs">
          <li v-for="s in sources.slice(0, 6)" :key="s.url" class="min-w-0 max-w-full"><a :href="s.url" target="_blank" rel="noopener noreferrer" class="inline-flex min-h-11 max-w-full items-center rounded-md border px-2.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"><span class="truncate">{{ s.title }}</span></a></li>
        </ul>
      </div>

      <div v-if="!streaming && msg.content" class="-mb-1 -ml-2 flex flex-wrap items-center">
        <ElfButton variant="ghost" size="sm" class="min-h-11 text-muted-foreground" aria-label="Copy this answer" @click="emit('copy')"><Copy />Copy</ElfButton>
        <ElfButton v-if="isLast" variant="ghost" size="sm" class="min-h-11 text-muted-foreground" :disabled="sending" aria-label="Answer again" @click="emit('retry')"><RotateCcw />Retry</ElfButton>
        <template v-if="saved">
          <ElfButton v-if="!msg.agentNote || msg.agentNote.undone" variant="ghost" size="sm" class="min-h-11 text-muted-foreground" aria-label="Send this exchange to my agent as a note" @click="emit('agent')"><BookmarkPlus />Send to my agent</ElfButton>
          <span v-else class="flex items-center gap-1 pl-2 text-xs text-muted-foreground">Sent to your agent
            <ElfButton variant="ghost" size="sm" class="min-h-11" @click="emit('undoAgent')"><Undo2 />Undo</ElfButton>
          </span>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* References inside tutor answers: another lesson reads as a small pill, a lesson passage as a dotted highlight. */
.chat-md :deep(a[href^='/projects/']) {
  display: inline-block;
  max-width: 100%;
  vertical-align: bottom;
  border-radius: 0.375rem;
  background: color-mix(in oklab, var(--color-primary) 12%, transparent);
  padding: 0 0.375rem;
  color: var(--color-primary);
  text-decoration: none;
}
.chat-md :deep(a[href^='/projects/']:hover) { background: color-mix(in oklab, var(--color-primary) 20%, transparent); }
.chat-md :deep(a[href='#passage']) {
  color: inherit;
  text-decoration: underline dotted;
  text-decoration-color: var(--color-primary);
  text-decoration-thickness: 2px;
  text-underline-offset: 3px;
  cursor: pointer;
}
.chat-md :deep(p:first-child) { margin-top: 0; }
.chat-md :deep(p:last-child) { margin-bottom: 0; }
</style>
