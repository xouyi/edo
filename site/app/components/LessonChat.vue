<script setup lang="ts">
import { ArrowDown, ImagePlus, Trash2 } from '@lucide/vue'
import type { ChatMsg, LiveActivity } from '~/composables/useChat'

// The tutor chat: an agent that can search and read your other lessons, save notes for the coding agent, quiz you,
// take quoted passages and images. Streaming, tool activity and history live in useChat; the pieces are in chat/.
const props = defineProps<{ project: string; lesson: string }>()
const quote = defineModel<string>('quote', { default: '' })
const emit = defineEmits<{
  /** The learner tapped a quoted passage or a passage link: show it in the lesson (the page may need to close the chat first). */
  jump: [quote: string]
}>()

interface Meta {
  ai: boolean
  webSearch: boolean
  starters: string[]
  limits: { message: number; images: number; quotes: number }
  messages: Omit<ChatMsg, 'state'>[]
}
const chat = useChat(() => props.project, () => props.lesson)
const { data, error, status } = await useApiFetch<Meta>(() => chat.base.value, { server: false, lazy: true })
watch(data, (d) => { if (d) { chat.setHistory(d.messages as never); void nextTick(() => { fit(); toEnd(true) }) } }, { immediate: true })

const max = computed(() => data.value?.limits.message ?? 2000)
const maxImages = computed(() => data.value?.limits.images ?? 4)
const maxQuotes = computed(() => data.value?.limits.quotes ?? 4)
const off = computed(() => data.value?.ai === false)

const text = ref('')
const quotes = ref<string[]>([])
const images = useChatImages(maxImages)
const composer = ref<{ focus(): void; el: HTMLElement | null } | null>(null)
const root = ref<HTMLElement | null>(null)
const viewing = ref('')
const notice = ref('')

// ---- quotes: "Ask about this" in the lesson hands over one passage at a time; they are collected here ---------
watch(quote, (q) => {
  if (!q) return
  quote.value = ''
  const clean = q.replace(/\s+/g, ' ').trim()
  if (!clean || quotes.value.includes(clean)) return
  if (quotes.value.length >= maxQuotes.value) { notice.value = `At most ${maxQuotes.value} quotes per message.`; return }
  notice.value = ''
  quotes.value.push(clean)
  void nextTick(() => composer.value?.focus())
}, { immediate: true })

// ---- sending -------------------------------------------------------------------------------------------------

async function send(override?: string) {
  const t = (override ?? text.value).trim()
  if (chat.sending.value || off.value || (!t && !images.items.value.length)) return
  const draft = { text: t, quotes: [...quotes.value], images: images.take() }
  if (override === undefined) text.value = ''
  quotes.value = []
  notice.value = ''
  pin()
  await chat.send(draft, (d) => {
    // The server did not take it: give everything back.
    if (override === undefined) text.value = d.text
    quotes.value = d.quotes
    images.items.value = d.images
  })
}

function pin() {
  pinned.value = true
  void nextTick(() => toEnd(false))
}

// ---- scrolling: follow the answer while the reader is at the end, stop when they scroll up ------------------
const pinned = ref(true)
const end = ref<HTMLElement | null>(null)
let scroller: HTMLElement | null = null

function findScroller(): HTMLElement {
  for (let el = root.value?.parentElement ?? null; el; el = el.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(el).overflowY)) return el
  }
  return document.scrollingElement as HTMLElement
}
function distance(): number {
  const s = scroller ?? (scroller = findScroller())
  return s.scrollHeight - s.scrollTop - s.clientHeight
}
function onScroll() {
  pinned.value = distance() < 90
}
function toEnd(instant = true) {
  const s = (scroller = findScroller())
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  s.scrollTo({ top: s.scrollHeight, behavior: instant || reduce ? 'auto' : 'smooth' })
}
function jumpToLatest() {
  pinned.value = true
  toEnd(false)
}
// Anchor the composer at the bottom of the panel even while the conversation is short: the root is at least as tall
// as the visible part of whatever scrolls around it.
const minHeight = ref(0)
const padBottom = ref(0)
const surface = ref('transparent')
/** The first opaque background behind the chat (a card, the page, a sheet): the composer backdrop must match it in every theme. */
function surfaceColor(from: HTMLElement | null): string {
  for (let el = from; el; el = el.parentElement) {
    const c = getComputedStyle(el).backgroundColor
    if (c && c !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(c) && !/\/\s*0(\.0+)?%?\)$/.test(c)) return c
  }
  return 'transparent'
}
function fit() {
  const el = root.value
  if (!el) return
  const s = findScroller()
  const isDoc = s === document.scrollingElement
  const top = isDoc ? el.getBoundingClientRect().top + s.scrollTop : el.getBoundingClientRect().top - s.getBoundingClientRect().top + s.scrollTop
  const pad = isDoc ? 16 : parseFloat(getComputedStyle(s).paddingBottom) || 0
  minHeight.value = Math.max(0, Math.floor((isDoc ? window.innerHeight : s.clientHeight) - top - pad))
  padBottom.value = isDoc ? 0 : Math.round(pad)
  surface.value = surfaceColor(el.parentElement)
}
onMounted(() => {
  scroller = findScroller()
  fit()
  window.addEventListener('resize', fit)
  const ro = new ResizeObserver(fit)
  if (scroller !== document.scrollingElement) ro.observe(scroller)
  // Anything that makes the conversation taller (an answer finishing, an image loading, markdown rendering) keeps the end in view while the reader is there.
  const themeWatch = new MutationObserver(fit)
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] })
  const grow = new ResizeObserver(() => { if (pinned.value) toEnd(true) })
  if (root.value) grow.observe(root.value)
  onBeforeUnmount(() => { window.removeEventListener('resize', fit); ro.disconnect(); grow.disconnect(); themeWatch.disconnect() })
  const target: EventTarget = scroller === document.scrollingElement ? window : scroller
  target.addEventListener('scroll', onScroll, { passive: true })
  onBeforeUnmount(() => target.removeEventListener('scroll', onScroll))
})
// While an answer streams, stay at its end if (and only if) the reader is there.
const tail = computed(() => {
  const m = chat.messages.value.at(-1)
  return m ? `${chat.messages.value.length}:${m.content.length}:${m.activity.length}:${m.activity.filter((a) => a.running).length}:${m.state ?? ''}` : ''
})
watch(tail, () => { if (pinned.value) void nextTick(() => toEnd(true)) })

// ---- phone keyboard: keep the composer above it (the layout viewport does not shrink on most phones) ----------
const kb = ref(0)
function onViewport() {
  const v = window.visualViewport
  kb.value = v && document.activeElement?.closest('[data-chat-composer]') ? Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)) : 0
}
onMounted(() => {
  window.visualViewport?.addEventListener('resize', onViewport)
  window.visualViewport?.addEventListener('scroll', onViewport)
  document.addEventListener('focusout', onViewport)
})
onBeforeUnmount(() => {
  window.visualViewport?.removeEventListener('resize', onViewport)
  window.visualViewport?.removeEventListener('scroll', onViewport)
  document.removeEventListener('focusout', onViewport)
})

// ---- quote jumps ---------------------------------------------------------------------------------------------
const hasJumpListener = !!getCurrentInstance()?.vnode.props?.onJump
function jump(q: string) {
  if (hasJumpListener) return emit('jump', q)
  // The lesson page may be hiding the text behind this chat (phone sheet, tablet tab): it listens for this
  // event, shows the text and jumps itself, and cancels the event to say so.
  if (!window.dispatchEvent(new CustomEvent('edo:jump-quote', { detail: q, cancelable: true }))) return
  if (!jumpToPassage(q)) toast('That passage is not visible right now', { description: 'Close the chat to see the lesson text.' })
}
useHead({ style: [{ key: 'edo-quote-highlight', innerHTML: '::highlight(edo-quote){background-color:color-mix(in oklab,var(--color-primary) 32%,transparent);color:inherit}' }] })

// ---- drag and drop / paste -----------------------------------------------------------------------------------
const dragging = ref(false)
let dragDepth = 0
const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files')
function onDragEnter(e: DragEvent) { if (hasFiles(e)) { dragDepth++; dragging.value = true } }
function onDragLeave() { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dragging.value = false }
function onDrop(e: DragEvent) {
  dragDepth = 0
  dragging.value = false
  if (!hasFiles(e)) return
  e.preventDefault()
  void images.add([...(e.dataTransfer?.files ?? [])])
}

// ---- per-message actions -------------------------------------------------------------------------------------
async function copy(m: ChatMsg) {
  try {
    await navigator.clipboard.writeText(m.content)
    toast.success('Copied')
  } catch {
    toast.error('Could not copy', { description: 'Select the text and copy it by hand.' })
  }
}
async function toAgent(m: ChatMsg) {
  try {
    await chat.sendToAgent(m)
    toast.success('Sent to your agent', { description: 'It will see this the next time it revises the lesson.' })
  } catch (e) {
    toast.error('Could not save', { description: errorMessage(e) })
  }
}
async function suggest(m: ChatMsg, url: string) {
  try {
    await chat.suggestVideo(m, url)
    toast.success('Suggested to your agent', { description: 'It will see it the next time it revises the lesson.' })
  } catch (e) {
    toast.error('Could not save', { description: errorMessage(e) })
  }
}
async function undo(run: () => Promise<void>) {
  try { await run() } catch (e) { toast.error('Could not undo', { description: errorMessage(e) }) }
}

const clearOpen = ref(false)
async function clearChat() {
  try {
    await chat.clear()
    toast.success('Chat cleared')
  } catch (e) {
    toast.error('Could not clear the chat', { description: errorMessage(e) })
  }
}

const lastAssistant = computed(() => [...chat.messages.value].reverse().find((m) => m.role === 'assistant')?.id)
const empty = computed(() => !chat.messages.value.length)
</script>

<template>
  <div
    ref="root"
    class="relative flex min-w-0 max-w-2xl flex-col gap-4"
    :style="{ minHeight: minHeight ? `${minHeight}px` : undefined }"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <ElfSkeleton v-if="status === 'pending' && !data" class="h-32 w-full" />
    <ElfAlert v-else-if="error" variant="destructive"><ElfAlertTitle>Could not load the chat</ElfAlertTitle><ElfAlertDescription>Check your connection and reopen the tab.</ElfAlertDescription></ElfAlert>

    <template v-else>
      <AiNotice v-if="off" />

      <div v-if="!empty" class="flex items-center justify-between gap-2">
        <p class="min-w-0 text-xs leading-snug text-muted-foreground">Uses this lesson{{ data?.webSearch ? ', your other lessons and the web' : ' and your other lessons' }}</p>
        <ElfAlertDialog v-model:open="clearOpen">
          <ElfAlertDialogTrigger as-child>
            <ElfButton variant="ghost" size="sm" class="-mr-2 min-h-11 shrink-0 text-muted-foreground" :disabled="chat.sending.value"><Trash2 />Clear chat</ElfButton>
          </ElfAlertDialogTrigger>
          <ElfAlertDialogContent>
            <ElfAlertDialogHeader>
              <ElfAlertDialogTitle>Delete this chat?</ElfAlertDialogTitle>
              <ElfAlertDialogDescription>All questions, answers and attached images for this lesson will be deleted. Notes already saved for your agent stay. This cannot be undone.</ElfAlertDialogDescription>
            </ElfAlertDialogHeader>
            <ElfAlertDialogFooter>
              <ElfAlertDialogCancel>Cancel</ElfAlertDialogCancel>
              <ElfAlertDialogAction variant="destructive" @click="clearChat">Delete</ElfAlertDialogAction>
            </ElfAlertDialogFooter>
          </ElfAlertDialogContent>
        </ElfAlertDialog>
      </div>

      <!-- Empty: what the tutor can do, and a few ways to start. -->
      <section v-if="empty && !off" class="flex flex-col gap-3 py-2">
        <div>
          <h3 class="text-base font-semibold">Ask anything</h3>
          <p class="mt-1 text-sm text-muted-foreground">I know this lesson, but you set the topic: ask for code, a deeper explanation, a review of something you paste, or anything else. Select text in the lesson and tap “Ask about this” to attach it. Add a screenshot with <ImagePlus class="inline size-3.5 align-text-bottom" aria-hidden="true" />. I can also look through your other lessons and pass on what is unclear to your agent.</p>
        </div>
        <ul class="flex flex-col gap-2" aria-label="Ways to start">
          <li v-for="s in data?.starters" :key="s">
            <button type="button" class="flex min-h-11 w-full items-center rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring" :disabled="chat.sending.value" @click="send(s)">{{ s }}</button>
          </li>
        </ul>
      </section>

      <ol v-if="!empty" class="flex flex-col gap-5" aria-live="polite" aria-label="Conversation">
        <li v-for="m in chat.messages.value" :key="m.id" class="min-w-0">
          <ChatMessage
            :msg="m"
            :base="chat.base.value"
            :is-last="m.id === lastAssistant"
            :sending="chat.sending.value"
            @jump="jump"
            @image="(u) => (viewing = u)"
            @copy="copy(m)"
            @retry="chat.retry()"
            @agent="toAgent(m)"
            @suggest="(url: string) => suggest(m, url)"
            @undo-agent="undo(() => chat.undoAgentNote(m))"
            @undo="(e: LiveActivity) => undo(() => chat.undoNote(e))"
          />
        </li>
      </ol>

      <ElfAlert v-if="chat.failure.value" variant="destructive" role="alert">
        <ElfAlertTitle>{{ chat.failure.value.message }}</ElfAlertTitle>
        <ElfAlertDescription>
          {{ chat.failure.value.hint }}
          <ElfButton v-if="chat.failure.value.canRetry && chat.messages.value.some((m) => m.role === 'user' && !m.id.startsWith('tmp-'))" size="sm" variant="outline" class="mt-2 min-h-11" :disabled="chat.sending.value" @click="chat.retry()">Try again</ElfButton>
        </ElfAlertDescription>
      </ElfAlert>

      <div ref="end" aria-hidden="true" />

      <!-- Sticks to the bottom of whatever scrolls, above the phone keyboard and the safe area. -->
      <div
        v-if="!off"
        class="sticky z-10 -mx-1 mt-auto flex flex-col gap-2 px-1 pt-4"
        :style="{
          bottom: `${kb - padBottom}px`,
          marginBottom: `${-padBottom}px`,
          paddingBottom: `calc(${padBottom}px + max(0.25rem, env(safe-area-inset-bottom)))`,
          background: `linear-gradient(to top, ${surface} calc(100% - 0.75rem), transparent)`,
        }"
        data-chat-composer
      >
        <Transition enter-active-class="motion-safe:transition motion-safe:duration-150" enter-from-class="opacity-0 translate-y-1" leave-active-class="motion-safe:transition motion-safe:duration-100" leave-to-class="opacity-0">
          <ElfButton v-if="!pinned && !empty" type="button" variant="secondary" size="sm" class="absolute -top-10 right-1 min-h-11 rounded-full shadow-md" @click="jumpToLatest"><ArrowDown />Jump to latest</ElfButton>
        </Transition>
        <p v-if="notice" class="text-xs text-muted-foreground" role="status">{{ notice }}</p>
        <ChatComposer
          ref="composer"
          v-model:text="text"
          :quotes="quotes"
          :images="images.items.value"
          :busy-images="images.busy.value"
          :sending="chat.sending.value"
          :disabled="off"
          :max="max"
          :max-images="maxImages"
          :problem="images.problem.value"
          @send="send()"
          @stop="chat.stop()"
          @remove-quote="(i) => quotes.splice(i, 1)"
          @jump="jump"
          @attach="(f) => images.add(f)"
          @remove-image="(id) => images.remove(id)"
          @open-image="(u) => (viewing = u)"
        />
      </div>

      <div v-if="dragging" class="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-background/85 text-sm font-medium" role="status">
        Drop images to attach them
      </div>
      <ChatLightbox v-model:url="viewing" />
    </template>
  </div>
</template>
