<script setup lang="ts">
import { ArrowRight, Check, RotateCcw } from '@lucide/vue'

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
  questions: QuizQuestion[]
  /** Posts the answer to the server and returns the graded result. */
  answerFn: (q: QuizQuestion, answer: number | number[] | string, selfGrade?: Grade) => Promise<AnswerResult>
}>()
const emit = defineEmits<{ finished: [stats: Record<Grade, number>] }>()

const idx = ref(0)
const single = ref<string>('')
const multi = ref<number[]>([])
const text = ref('')
const busy = ref(false)
const res = ref<AnswerResult | null>(null)
const outcomes = ref<Grade[]>([])
const finished = ref(false)
const failed = ref('')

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
  if (input.value === null || !q.value) return
  busy.value = true
  failed.value = ''
  try {
    const r = await props.answerFn(q.value, input.value, selfGrade)
    res.value = r
    if (!r.selfGrade && r.result) outcomes.value.push(r.result)
  } catch (e) {
    failed.value = errorMessage(e, 'Could not send your answer. Try again.')
  } finally {
    busy.value = false
  }
}

function next() {
  if (idx.value + 1 >= props.questions.length) {
    finished.value = true
    emit('finished', stats.value)
    return
  }
  idx.value++
  clearInput()
}

const VERDICT = {
  correct: { variant: 'success', title: 'Correct' },
  partial: { variant: 'warning', title: 'Partly correct' },
  incorrect: { variant: 'destructive', title: 'Incorrect' },
} as const
const optionClass = (i: number) => {
  if (!res.value || q.value?.type === 'open') return ''
  if (correctSet.value.has(i)) return 'border-success bg-success/10'
  if (chosen.value.has(i)) return 'border-destructive bg-destructive/10'
  return 'opacity-70'
}
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-4">
    <template v-if="!finished && q">
      <div class="flex flex-col gap-1.5">
        <div class="flex justify-between text-sm text-muted-foreground">
          <span>Question {{ idx + 1 }} of {{ questions.length }}</span>
          <slot name="meta" :q="q" :index="idx" />
        </div>
        <ElfProgress :model-value="idx + (res && !res.selfGrade ? 1 : 0)" :max="questions.length" size="sm" label="Quiz progress" />
      </div>

      <h2 class="text-lg font-semibold leading-snug">{{ q.prompt }}</h2>

      <ElfRadioGroup v-if="q.type === 'single'" v-model="single" :disabled="!!res || busy" aria-label="Options" class="gap-2">
        <div v-for="(o, i) in q.options" :key="i" class="flex items-start gap-3 rounded-lg border p-3" :class="optionClass(i)">
          <ElfRadioGroupItem :id="`${q.id}-o${i}`" :value="String(i)" class="mt-0.5" />
          <ElfLabel :for="`${q.id}-o${i}`" class="flex-1 cursor-pointer font-normal leading-snug">{{ o }}</ElfLabel>
        </div>
      </ElfRadioGroup>

      <div v-else-if="q.type === 'multi'" class="flex flex-col gap-2" role="group" aria-label="Options (you can pick more than one)">
        <p class="text-sm text-muted-foreground">Select all that are correct.</p>
        <div v-for="(o, i) in q.options" :key="i" class="flex items-start gap-3 rounded-lg border p-3" :class="optionClass(i)">
          <ElfCheckbox :id="`${q.id}-o${i}`" :model-value="multi.includes(i)" :disabled="!!res || busy" class="mt-0.5" @update:model-value="(v: boolean | 'indeterminate') => toggle(i, v)" />
          <ElfLabel :for="`${q.id}-o${i}`" class="flex-1 cursor-pointer font-normal leading-snug">{{ o }}</ElfLabel>
        </div>
      </div>

      <div v-else class="flex flex-col gap-2">
        <ElfLabel :for="`${q.id}-text`">Your answer</ElfLabel>
        <ElfTextarea :id="`${q.id}-text`" v-model="text" auto-resize :rows="4" :maxlength="2000" :disabled="!!res || busy" placeholder="Write it in your own words" class="max-h-64" />
      </div>

      <ElfAlert v-if="failed" variant="destructive"><ElfAlertDescription>{{ failed }}</ElfAlertDescription></ElfAlert>

      <ElfButton v-if="!res" size="lg" :loading="busy" :disabled="input === null" @click="submit()"><Check />Check answer</ElfButton>

      <!-- Open question and no AI grade: show the reference and let the learner judge themselves. -->
      <template v-else-if="res.selfGrade">
        <ElfAlert variant="info">
          <ElfAlertTitle>Grade yourself</ElfAlertTitle>
          <ElfAlertDescription>AI grading is not available right now. Compare your answer with the reference answer and grade yourself.</ElfAlertDescription>
        </ElfAlert>
        <div class="rounded-lg border p-3 text-sm">
          <p class="mb-1 font-medium">Reference answer</p>
          <ClientOnly><ElfMarkdown :source="String(res.answer)" /></ClientOnly>
        </div>
        <p v-if="res.explanation" class="text-sm text-muted-foreground">{{ res.explanation }}</p>
        <div class="grid grid-cols-3 gap-2">
          <ElfButton variant="secondary" :loading="busy" @click="submit('correct')">Got it</ElfButton>
          <ElfButton variant="secondary" :loading="busy" @click="submit('partial')">Partly</ElfButton>
          <ElfButton variant="secondary" :loading="busy" @click="submit('incorrect')">Missed it</ElfButton>
        </div>
      </template>

      <template v-else-if="res.result">
        <ElfAlert :variant="VERDICT[res.result].variant">
          <ElfAlertTitle>{{ VERDICT[res.result].title }}</ElfAlertTitle>
          <ElfAlertDescription v-if="res.feedback">{{ res.feedback }}</ElfAlertDescription>
        </ElfAlert>
        <div v-if="q.type === 'open'" class="rounded-lg border p-3 text-sm">
          <p class="mb-1 font-medium">Reference answer</p>
          <ClientOnly><ElfMarkdown :source="String(res.answer)" /></ClientOnly>
        </div>
        <div v-if="res.explanation" class="text-sm">
          <p class="mb-1 font-medium">Explanation</p>
          <ClientOnly><ElfMarkdown :source="res.explanation" /></ClientOnly>
        </div>
        <ElfButton size="lg" @click="next">{{ idx + 1 >= questions.length ? 'Finish' : 'Next question' }}<ArrowRight /></ElfButton>
      </template>
    </template>

    <template v-else-if="finished">
      <h2 class="text-lg font-semibold">Done</h2>
      <div class="grid grid-cols-3 gap-2 text-center">
        <ElfCard><ElfCardContent class="py-3"><p class="text-2xl font-bold text-success-text">{{ stats.correct }}</p><p class="text-xs text-muted-foreground">Correct</p></ElfCardContent></ElfCard>
        <ElfCard><ElfCardContent class="py-3"><p class="text-2xl font-bold">{{ stats.partial }}</p><p class="text-xs text-muted-foreground">Partly</p></ElfCardContent></ElfCard>
        <ElfCard><ElfCardContent class="py-3"><p class="text-2xl font-bold text-destructive-text">{{ stats.incorrect }}</p><p class="text-xs text-muted-foreground">Incorrect</p></ElfCardContent></ElfCard>
      </div>
      <slot name="done" :stats="stats" :restart="reset">
        <ElfButton variant="outline" @click="reset"><RotateCcw />Start over</ElfButton>
      </slot>
    </template>
  </div>
</template>
