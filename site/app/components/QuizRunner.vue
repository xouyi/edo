<script setup lang="ts">
import { ArrowRight, Check, CircleDot, RotateCcw, X } from '@lucide/vue'

export interface QuizQuestion {
  id: string
  type: 'single' | 'multi' | 'open'
  prompt: string
  options?: string[]
}
export interface AnswerResult {
  selfGrade?: boolean
  result?: 'correct' | 'partial' | 'incorrect'
  feedback?: string | null
  answer: number | number[] | string
  explanation: string | null
  dueAt?: string | null
}
type Grade = 'correct' | 'partial' | 'incorrect'

const props = defineProps<{
  /** Focused one-card flow: full-height card, bigger targets, keyboard shortcuts (the review session). */
  focus?: boolean
  questions: QuizQuestion[]
  /** Posts the answer to the server and returns the graded result. */
  answerFn: (q: QuizQuestion, answer: number | number[] | string, selfGrade?: Grade) => Promise<AnswerResult>
}>()
const emit = defineEmits<{ finished: [stats: Record<Grade, number>, missed: QuizQuestion[]] }>()

const idx = ref(0)
const single = ref<string>('')
const multi = ref<number[]>([])
const text = ref('')
const busy = ref(false)
const res = ref<AnswerResult | null>(null)
const outcomes = ref<Grade[]>([])
const missed = ref<QuizQuestion[]>([])
const finished = ref(false)
const failed = ref('')
const doneHeading = ref<HTMLElement | null>(null)
// The question disappears when the last one is done: keep the keyboard at the summary, so Tab reaches its buttons next.
watch(finished, (f) => { if (f) void nextTick(() => doneHeading.value?.focus({ preventScroll: true })) })

const q = computed(() => props.questions[idx.value])
const input = computed<number | number[] | string | null>(() => {
  const cur = q.value
  if (!cur) return null
  if (cur.type === 'single') return single.value === '' ? null : Number(single.value)
  if (cur.type === 'multi') return multi.value.length ? [...multi.value].sort((a, b) => a - b) : null
  return text.value.trim() ? text.value.trim() : null
})
const stats = computed(() => ({
  correct: outcomes.value.filter((o) => o === 'correct').length,
  partial: outcomes.value.filter((o) => o === 'partial').length,
  incorrect: outcomes.value.filter((o) => o === 'incorrect').length,
}))
const correctSet = computed(() => {
  const a = res.value?.answer
  return new Set(typeof a === 'number' ? [a] : Array.isArray(a) ? a : [])
})
const chosen = computed(() => new Set(Array.isArray(input.value) ? input.value : typeof input.value === 'number' ? [input.value] : []))

function reset() {
  idx.value = 0
  outcomes.value = []
  missed.value = []
  finished.value = false
  clearInput()
}
function clearInput() {
  single.value = ''
  multi.value = []
  text.value = ''
  res.value = null
  failed.value = ''
}
watch(() => props.questions, reset)

function toggle(i: number, on: boolean | 'indeterminate') {
  multi.value = on === true ? [...new Set([...multi.value, i])] : multi.value.filter((x) => x !== i)
}

async function submit(selfGrade?: Grade) {
  // A second Enter (or double tap) while the first answer is on its way must not post the answer twice.
  if (input.value === null || !q.value || busy.value) return
  busy.value = true
  failed.value = ''
  try {
    const r = await props.answerFn(q.value, input.value, selfGrade)
    res.value = r
    if (r.result && !r.selfGrade) record(r.result)
    else if (selfGrade) record(selfGrade)
  } catch (e) {
    failed.value = errorMessage(e, 'Could not send your answer. Try again.')
  } finally {
    busy.value = false
  }
}

function record(g: Grade) {
  outcomes.value.push(g)
  if (g !== 'correct' && q.value) missed.value.push(q.value)
}

function next() {
  if (idx.value + 1 >= props.questions.length) {
    finished.value = true
    emit('finished', stats.value, missed.value)
    return
  }
  idx.value++
  clearInput()
}

// ---- keyboard (focus mode): 1-9 pick options, Enter checks the answer or moves on --------------------------------
function onKey(e: KeyboardEvent) {
  if (!props.focus || finished.value || !q.value || e.altKey) return
  const t = e.target as HTMLElement | null
  const typing = !!t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)
  if (e.key === 'Enter') {
    if (typing && t!.tagName === 'TEXTAREA' && !(e.ctrlKey || e.metaKey)) return
    if (t?.tagName === 'BUTTON' || t?.closest('[role="radio"],[role="checkbox"]')) return // Enter on a focused control keeps its own meaning
    e.preventDefault()
    if (!res.value) void submit()
    else if (res.value.selfGrade) return
    else next()
    return
  }
  if (typing || res.value || busy.value || e.ctrlKey || e.metaKey) return
  const n = Number(e.key)
  const cur = q.value
  if (!Number.isInteger(n) || n < 1 || !cur.options || n > cur.options.length) return
  e.preventDefault()
  if (cur.type === 'single') single.value = String(n - 1)
  else if (cur.type === 'multi') toggle(n - 1, !multi.value.includes(n - 1))
}
onMounted(() => window.addEventListener('keydown', onKey))
// Focus mode with a keyboard or mouse: an open question starts in its text box (a phone would pop up its keyboard, so not there).
function focusAnswerBox() {
  if (!props.focus || finished.value || q.value?.type !== 'open' || !matchMedia('(hover: hover) and (pointer: fine)').matches) return
  void nextTick(() => document.getElementById(`${q.value!.id}-text`)?.focus({ preventScroll: true }))
}
watch(() => q.value?.id, focusAnswerBox)
onMounted(focusAnswerBox)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
const OPTION_LETTERS = '123456789'

const VERDICT = {
  correct: { bar: 'border-success', text: 'text-success-text', icon: Check, title: 'Correct' },
  partial: { bar: 'border-warning', text: 'text-warning-text', icon: CircleDot, title: 'Partly correct' },
  incorrect: { bar: 'border-destructive', text: 'text-destructive-text', icon: X, title: 'Not quite' },
} as const
const optionClass = (i: number) => {
  if (!res.value || q.value?.type === 'open') return chosen.value.has(i) ? 'border-primary bg-primary/10' : 'hover:bg-accent/50'
  if (correctSet.value.has(i)) return 'border-success bg-success/10'
  if (chosen.value.has(i)) return 'border-destructive bg-destructive/10'
  return 'opacity-60'
}
</script>

<template>
  <div class="flex flex-col gap-5" :class="focus ? 'mx-auto min-h-[calc(100svh-7.5rem-env(safe-area-inset-bottom))] w-full max-w-xl md:min-h-[calc(100svh-9rem)]' : 'max-w-2xl'">
    <template v-if="!finished && q">
      <div class="flex flex-col gap-2">
        <ElfProgress :model-value="idx + (res && !res.selfGrade ? 1 : 0)" :max="questions.length" size="sm" label="Quiz progress" />
        <div class="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          <span class="shrink-0 tabular-nums">{{ idx + 1 }} of {{ questions.length }}</span>
          <span class="min-w-0 truncate"><slot name="meta" :q="q" :index="idx" /></span>
        </div>
      </div>

      <h2 :key="q.id" class="pop-in text-balance font-semibold leading-snug" :class="focus ? 'my-2 text-2xl md:my-4 md:text-center md:text-[1.75rem] md:leading-tight' : 'text-lg'">{{ q.prompt }}</h2>

      <ElfRadioGroup v-if="q.type === 'single'" v-model="single" :disabled="!!res || busy" aria-label="Options" class="gap-2.5">
        <ElfLabel
          v-for="(o, i) in q.options"
          :key="i"
          :for="`${q.id}-o${i}`"
          class="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border p-3.5 font-normal leading-snug transition-colors active:bg-accent"
          :class="[optionClass(i), focus && 'md:min-h-16']"
        >
          <ElfRadioGroupItem :id="`${q.id}-o${i}`" :value="String(i)" class="shrink-0" />
          <span class="flex-1">{{ o }}</span>
          <Check v-if="res && correctSet.has(i)" class="size-5 shrink-0 text-success-text" aria-label="Correct answer" />
          <X v-else-if="res && chosen.has(i)" class="size-5 shrink-0 text-destructive-text" aria-label="Your answer, wrong" />
          <kbd v-else-if="focus" class="hidden size-6 shrink-0 items-center justify-center rounded border text-xs text-muted-foreground md:flex" aria-hidden="true">{{ OPTION_LETTERS[i] }}</kbd>
        </ElfLabel>
      </ElfRadioGroup>

      <div v-else-if="q.type === 'multi'" class="flex flex-col gap-2.5" role="group" aria-label="Options (you can pick more than one)">
        <p class="text-center text-sm text-muted-foreground" :class="!focus && 'text-left'">Select all that are correct.</p>
        <ElfLabel
          v-for="(o, i) in q.options"
          :key="i"
          :for="`${q.id}-o${i}`"
          class="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border p-3.5 font-normal leading-snug transition-colors active:bg-accent"
          :class="[optionClass(i), focus && 'md:min-h-16']"
        >
          <ElfCheckbox :id="`${q.id}-o${i}`" :model-value="multi.includes(i)" :disabled="!!res || busy" class="shrink-0" @update:model-value="(v: boolean | 'indeterminate') => toggle(i, v)" />
          <span class="flex-1">{{ o }}</span>
          <Check v-if="res && correctSet.has(i)" class="size-5 shrink-0 text-success-text" aria-label="Correct answer" />
          <X v-else-if="res && chosen.has(i)" class="size-5 shrink-0 text-destructive-text" aria-label="Your answer, wrong" />
          <kbd v-else-if="focus" class="hidden size-6 shrink-0 items-center justify-center rounded border text-xs text-muted-foreground md:flex" aria-hidden="true">{{ OPTION_LETTERS[i] }}</kbd>
        </ElfLabel>
      </div>

      <div v-else class="flex flex-col gap-2">
        <ElfLabel :for="`${q.id}-text`">Your answer</ElfLabel>
        <ElfTextarea :id="`${q.id}-text`" v-model="text" auto-resize :rows="focus ? 6 : 4" :maxlength="2000" :disabled="!!res || busy" placeholder="Write it in your own words" class="max-h-72 text-base" />
        <p v-if="focus && !res" class="hidden text-xs text-muted-foreground md:block"><ElfKbd>Ctrl</ElfKbd> + <ElfKbd>Enter</ElfKbd> to check</p>
      </div>

      <ElfAlert v-if="failed" variant="destructive"><ElfAlertDescription>{{ failed }}</ElfAlertDescription></ElfAlert>

      <!-- Open question and no AI grade: show the reference and let the learner judge themselves. -->
      <template v-if="res?.selfGrade">
        <ElfAlert variant="info">
          <ElfAlertTitle>Grade yourself</ElfAlertTitle>
          <ElfAlertDescription>AI grading is not available right now. Compare your answer with the reference answer and grade yourself.</ElfAlertDescription>
        </ElfAlert>
        <div class="text-sm">
          <p class="mb-1 font-medium">Reference answer</p>
          <ClientOnly><ElfMarkdown :source="String(res.answer)" /></ClientOnly>
        </div>
        <p v-if="res.explanation" class="text-sm text-muted-foreground">{{ res.explanation }}</p>
        <div class="grid grid-cols-3 gap-2">
          <ElfButton variant="secondary" size="lg" class="min-h-12" :loading="busy" @click="submit('correct')">Got it</ElfButton>
          <ElfButton variant="secondary" size="lg" class="min-h-12" :loading="busy" @click="submit('partial')">Partly</ElfButton>
          <ElfButton variant="secondary" size="lg" class="min-h-12" :loading="busy" @click="submit('incorrect')">Missed it</ElfButton>
        </div>
      </template>

      <template v-else-if="res?.result">
        <div class="pop-in flex flex-col gap-1 border-l-4 pl-4" :class="VERDICT[res.result].bar" role="status">
          <p class="flex items-center gap-2 text-lg font-semibold" :class="VERDICT[res.result].text"><component :is="VERDICT[res.result].icon" class="size-5" />{{ VERDICT[res.result].title }}</p>
          <p v-if="res.feedback" class="text-sm text-muted-foreground">{{ res.feedback }}</p>
        </div>
        <div v-if="q.type === 'open'" class="text-sm">
          <p class="mb-1 font-medium">Reference answer</p>
          <ClientOnly><ElfMarkdown :source="String(res.answer)" /></ClientOnly>
        </div>
        <div v-if="res.explanation" class="text-sm text-muted-foreground">
          <p class="mb-1 font-medium text-foreground">Why</p>
          <ClientOnly><ElfMarkdown :source="res.explanation" /></ClientOnly>
        </div>
      </template>

      <!-- The main action sits at the bottom, where the thumb is. -->
      <div v-if="!res || res.result" class="sticky z-10 mt-auto" :class="focus ? 'bottom-0 -mx-4 bg-linear-to-t from-background from-70% to-transparent px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-5 md:-mx-8 md:px-8' : 'bottom-3 pt-2'">
        <ElfButton v-if="!res" size="lg" class="min-h-12 w-full" :loading="busy" :disabled="input === null" @click="submit()">
          <Check />Check answer<ElfKbd v-if="focus" class="ml-2 hidden md:inline-flex">Enter</ElfKbd>
        </ElfButton>
        <ElfButton v-else size="lg" class="min-h-12 w-full" @click="next">
          {{ idx + 1 >= questions.length ? 'Finish' : 'Next question' }}<ArrowRight /><ElfKbd v-if="focus" class="ml-2 hidden md:inline-flex">Enter</ElfKbd>
        </ElfButton>
      </div>
    </template>

    <template v-else-if="finished">
      <h2 ref="doneHeading" tabindex="-1" class="text-2xl font-semibold outline-none" :class="focus && 'mt-4 md:text-center'">{{ focus ? 'Session complete' : 'Done' }}</h2>
      <div class="grid grid-cols-3 divide-x border-y py-4 text-center">
        <div><p class="text-3xl font-bold tabular-nums text-success-text">{{ stats.correct }}</p><p class="text-sm text-muted-foreground">Correct</p></div>
        <div><p class="text-3xl font-bold tabular-nums">{{ stats.partial }}</p><p class="text-sm text-muted-foreground">Partly</p></div>
        <div><p class="text-3xl font-bold tabular-nums text-destructive-text">{{ stats.incorrect }}</p><p class="text-sm text-muted-foreground">Missed</p></div>
      </div>
      <slot name="done" :stats="stats" :missed="missed" :restart="reset">
        <ElfButton variant="outline" size="lg" class="min-h-12" @click="reset"><RotateCcw />Start over</ElfButton>
      </slot>
    </template>
  </div>
</template>
