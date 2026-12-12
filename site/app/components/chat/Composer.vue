<script setup lang="ts">
import { ArrowUp, ImagePlus, Square } from '@lucide/vue'
import type { Attachment } from '~/composables/useChatImages'

const props = defineProps<{
  quotes: string[]
  images: Attachment[]
  busyImages: number
  sending: boolean
  disabled?: boolean
  max: number
  maxImages: number
  problem?: string
}>()
const text = defineModel<string>('text', { default: '' })
const emit = defineEmits<{ send: []; stop: []; removeQuote: [i: number]; jump: [q: string]; attach: [files: File[]]; removeImage: [id: string]; openImage: [url: string] }>()

const file = ref<HTMLInputElement | null>(null)
const root = ref<HTMLElement | null>(null)

const canSend = computed(() => !props.sending && !props.disabled && props.busyImages === 0 && (text.value.trim().length > 0 || props.images.length > 0))
const showCount = computed(() => text.value.length > props.max * 0.7)
const full = computed(() => props.images.length + props.busyImages >= props.maxImages)

function textarea(): HTMLTextAreaElement | null {
  return root.value?.querySelector('textarea') ?? null
}
function focus() {
  textarea()?.focus({ preventScroll: true })
}
defineExpose({ focus, el: root })

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Enter' || e.isComposing) return
  // Phones: Enter is a new line (the send button is right there). Desktop: Enter sends, Shift+Enter is a new line.
  const fine = window.matchMedia('(pointer: fine)').matches
  if ((fine && !e.shiftKey) || e.ctrlKey || e.metaKey) {
    e.preventDefault()
    if (canSend.value) emit('send')
  }
}
function onPaste(e: ClipboardEvent) {
  const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'))
  if (files.length) {
    e.preventDefault()
    emit('attach', files)
  }
}
function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  emit('attach', [...(input.files ?? [])])
  input.value = ''
}
</script>

<template>
  <div ref="root" class="rounded-2xl border bg-background shadow-sm transition-shadow focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 focus-within:ring-offset-0">
    <div v-if="quotes.length" class="flex flex-col gap-1.5 p-2 pb-0">
      <ChatQuote v-for="(q, i) in quotes" :key="i" :text="q" removable @jump="emit('jump', q)" @remove="emit('removeQuote', i)" />
    </div>

    <ul v-if="images.length || busyImages" class="flex flex-wrap gap-2 p-2 pb-0" aria-label="Attached images">
      <li v-for="a in images" :key="a.id" class="relative">
        <button type="button" class="block size-16 overflow-hidden rounded-lg border bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" aria-label="View image" @click="emit('openImage', a.url)">
          <img :src="a.url" alt="" class="size-full object-cover">
        </button>
        <button type="button" class="absolute -right-2 -top-2 flex size-11 items-center justify-center" aria-label="Remove this image" @click="emit('removeImage', a.id)">
          <span class="flex size-6 items-center justify-center rounded-full border bg-background text-foreground shadow-sm"><span aria-hidden="true" class="text-sm leading-none">×</span></span>
        </button>
      </li>
      <li v-for="n in busyImages" :key="`b${n}`" class="flex size-16 items-center justify-center rounded-lg border bg-muted" role="status" aria-label="Preparing image"><ElfSpinner size="sm" /></li>
    </ul>

    <ElfLabel for="chat-input" class="sr-only">Your question</ElfLabel>
    <ElfTextarea
      id="chat-input"
      v-model="text"
      auto-resize
      :rows="1"
      :maxlength="max"
      :disabled="disabled"
      placeholder="Ask about this lesson…"
      style="outline: none"
      class="max-h-40 min-h-11 resize-none rounded-2xl border-0 bg-transparent px-3.5 py-3 text-base shadow-none focus-visible:ring-0 md:text-sm"
      @keydown="onKey"
      @paste="onPaste"
    />

    <div class="flex items-center gap-1 px-1.5 pb-1.5">
      <input ref="file" type="file" accept="image/*" multiple class="sr-only" tabindex="-1" aria-hidden="true" @change="onPick">
      <ElfButton type="button" variant="ghost" size="icon" class="size-11 text-muted-foreground" :disabled="disabled || sending || full" aria-label="Attach an image" title="Attach an image" @click="file?.click()"><ImagePlus /></ElfButton>
      <p v-if="problem" class="min-w-0 flex-1 text-xs text-destructive" role="alert">{{ problem }}</p>
      <p v-else-if="showCount" class="min-w-0 flex-1 text-xs tabular-nums" :class="text.length >= max ? 'text-destructive' : 'text-muted-foreground'" aria-live="polite">{{ text.length }} / {{ max }}</p>
      <p v-else class="hidden min-w-0 flex-1 truncate text-xs text-muted-foreground [@media(pointer:fine)]:block">Enter to send, Shift+Enter for a new line</p>
      <ElfButton v-if="sending" type="button" variant="secondary" size="icon" class="ml-auto size-11 rounded-full" aria-label="Stop answering" title="Stop" @click="emit('stop')"><Square class="fill-current" /></ElfButton>
      <ElfButton v-else type="button" size="icon" class="ml-auto size-11 rounded-full" :disabled="!canSend" aria-label="Send" title="Send" @click="emit('send')"><ArrowUp /></ElfButton>
    </div>
  </div>
</template>
