<script setup lang="ts">
import { SendHorizontal, Trash2, X } from '@lucide/vue'

const props = defineProps<{ project: string; lesson: string }>()
const quote = defineModel<string>('quote', { default: '' })
const base = computed(() => `/api/app/lesson/${props.project}/${props.lesson}/chat`)

interface Msg { id: string; role: 'user' | 'assistant'; content: string }
interface History { ai: boolean; messages: Msg[] }
const { data, error, status } = await useApiFetch<History>(() => base.value, { server: false, lazy: true })

const messages = ref<Msg[]>([])
watch(data, (d) => { if (d) messages.value = [...d.messages] }, { immediate: true })

const text = ref('')
const streaming = ref('')
const sending = ref(false)
const failure = ref('')
const end = ref<HTMLElement | null>(null)
const MAX = 2000

const canSend = computed(() => !sending.value && text.value.trim().length > 0)

function scrollDown() {
  void nextTick(() => end.value?.scrollIntoView({ block: 'end', behavior: 'smooth' }))
}

async function send() {
  if (!canSend.value) return
  const message = text.value.trim()
  const q = quote.value
  sending.value = true
  failure.value = ''
  streaming.value = ''
  const shown = q ? `From the lesson:\n> ${q}\n\n${message}` : message
  messages.value.push({ id: `tmp-${Date.now()}`, role: 'user', content: shown })
  text.value = ''
  quote.value = ''
  scrollDown()
  try {
    const res = await fetch(base.value, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, quote: q || undefined }),
    })
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        await navigateTo(res.status === 403 ? '/login?denied=1' : '/login', { replace: true })
        return
      }
      const body = await res.json().catch(() => ({}))
      throw { data: body }
    }
    const reader = res.body!.getReader()
    const dec = new TextDecoder()
    let buf = ''
    let done = false
    while (true) {
      const { value, done: eof } = await reader.read()
      if (eof) break
      buf += dec.decode(value, { stream: true })
      let nl: number
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl)
        buf = buf.slice(nl + 1)
        if (!line) continue
        const ev = JSON.parse(line) as { t: 'delta'; text: string } | { t: 'done' } | { t: 'error'; code: string }
        if (ev.t === 'delta') {
          streaming.value += ev.text
          scrollDown()
        } else if (ev.t === 'done') {
          done = true
        } else {
          throw { data: { data: { code: ev.code } } }
        }
      }
    }
    if (!done) throw new Error('stream ended early')
    messages.value.push({ id: `a-${Date.now()}`, role: 'assistant', content: streaming.value })
  } catch (e) {
    failure.value = aiErrorMessage(e)
    // The question is already saved on the server; keep the text so it can be sent again.
    text.value = message
  } finally {
    streaming.value = ''
    sending.value = false
    scrollDown()
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    void send()
  }
}

const clearOpen = ref(false)
async function clearChat() {
  try {
    await api(base.value, { method: 'DELETE' })
    messages.value = []
    failure.value = ''
    toast.success('Chat cleared')
  } catch (e) {
    toast.error('Could not clear the chat', { description: errorMessage(e) })
  }
}
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-4">
    <ElfSkeleton v-if="status === 'pending' && !data" class="h-32 w-full" />
    <ElfAlert v-else-if="error" variant="destructive"><ElfAlertTitle>Could not load the chat</ElfAlertTitle></ElfAlert>

    <template v-else>
      <AiNotice v-if="data && !data.ai" />

      <div v-if="messages.length" class="flex items-center justify-between gap-2">
        <p class="text-sm text-muted-foreground">Chat about this lesson</p>
        <ElfAlertDialog v-model:open="clearOpen">
          <ElfAlertDialogTrigger as-child>
            <ElfButton variant="ghost" size="sm" class="min-h-11" :disabled="sending"><Trash2 />Clear chat</ElfButton>
          </ElfAlertDialogTrigger>
          <ElfAlertDialogContent>
            <ElfAlertDialogHeader>
              <ElfAlertDialogTitle>Delete this chat?</ElfAlertDialogTitle>
              <ElfAlertDialogDescription>All questions and answers for this lesson will be deleted. This cannot be undone.</ElfAlertDialogDescription>
            </ElfAlertDialogHeader>
            <ElfAlertDialogFooter>
              <ElfAlertDialogCancel>Cancel</ElfAlertDialogCancel>
              <ElfAlertDialogAction variant="destructive" @click="clearChat">Delete</ElfAlertDialogAction>
            </ElfAlertDialogFooter>
          </ElfAlertDialogContent>
        </ElfAlertDialog>
      </div>

      <p v-if="!messages.length && !sending" class="text-sm text-muted-foreground">
        Ask anything about this lesson. Select text and tap “Ask about this” to attach it to your question. Answers are short and based on the lesson.
      </p>

      <ul class="flex flex-col gap-3" aria-live="polite">
        <li v-for="m in messages" :key="m.id" class="flex" :class="m.role === 'user' ? 'justify-end' : 'justify-start'">
          <div
            class="min-w-0 max-w-[92%] rounded-xl px-3 py-2 text-sm"
            :class="m.role === 'user' ? 'whitespace-pre-wrap break-words bg-primary text-primary-foreground' : 'border bg-card'"
          >
            <template v-if="m.role === 'user'">{{ m.content }}</template>
            <ClientOnly v-else><ElfMarkdown :source="m.content" code-block /></ClientOnly>
          </div>
        </li>
        <li v-if="sending" class="flex justify-start">
          <div class="min-w-0 max-w-[92%] rounded-xl border bg-card px-3 py-2 text-sm">
            <ClientOnly v-if="streaming"><ElfMarkdown :source="streaming" /></ClientOnly>
            <span v-else class="flex items-center gap-2 text-muted-foreground"><ElfSpinner size="sm" />Thinking…</span>
          </div>
        </li>
      </ul>

      <ElfAlert v-if="failure" variant="destructive"><ElfAlertDescription>{{ failure }}</ElfAlertDescription></ElfAlert>
      <div ref="end" />

      <form class="flex flex-col gap-2" @submit.prevent="send">
        <div v-if="quote" class="flex items-start gap-2 rounded-lg border bg-muted/40 p-2 text-sm">
          <blockquote class="line-clamp-3 min-w-0 flex-1 border-l-2 pl-2 text-muted-foreground">{{ quote }}</blockquote>
          <ElfButton type="button" variant="ghost" size="icon" class="size-11 shrink-0" aria-label="Remove selected text" @click="quote = ''"><X /></ElfButton>
        </div>
        <ElfLabel for="chat-input" class="sr-only">Your question</ElfLabel>
        <ElfTextarea
          id="chat-input"
          v-model="text"
          auto-resize
          :rows="2"
          :maxlength="MAX"
          :disabled="data?.ai === false"
          placeholder="Ask a question about this lesson"
          class="max-h-48"
          @keydown="onKey"
        />
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs text-muted-foreground">{{ text.length }} / {{ MAX }}</span>
          <ElfButton type="submit" class="min-h-11 min-w-24" :loading="sending" :disabled="!canSend || data?.ai === false"><SendHorizontal />Send</ElfButton>
        </div>
      </form>
    </template>
  </div>
</template>
