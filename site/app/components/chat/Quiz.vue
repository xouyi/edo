<script setup lang="ts">
import { Check, X } from '@lucide/vue'

// One practice question the tutor gave in the chat. Graded by the same route as "Extra practice"; the answer stays sealed until answered.
interface Q { practiceId: string; id: string; type: 'single' | 'multi' | 'open'; prompt: string; options?: string[] }
interface Result { selfGrade?: boolean; result?: 'correct' | 'partial' | 'incorrect'; feedback?: string | null; answer: number | number[] | string; explanation: string | null }

const props = defineProps<{ question: Q; base: string }>()

const single = ref<number | null>(null)
const multi = ref<number[]>([])
const text = ref('')
const busy = ref(false)
const res = ref<Result | null>(null)
const error = ref('')
const self = ref<'correct' | 'partial' | 'incorrect' | null>(null)

const answer = computed<number | number[] | string | null>(() => {
  const q = props.question
  if (q.type === 'single') return single.value
  if (q.type === 'multi') return multi.value.length ? [...multi.value].sort((a, b) => a - b) : null
  return text.value.trim() || null
})
const correct = computed(() => {
  const a = res.value?.answer
  return new Set(typeof a === 'number' ? [a] : Array.isArray(a) ? a : [])
})
const outcome = computed(() => self.value ?? res.value?.result ?? null)

async function submit(selfGrade?: 'correct' | 'partial' | 'incorrect') {
  if (answer.value === null || busy.value) return
  busy.value = true
  error.value = ''
  try {
    res.value = await api<Result>(`${props.base.replace(/\/chat$/, "")}/quiz/practice-answer`, { method: 'POST', body: { practiceId: props.question.practiceId, answer: answer.value, selfGrade } })
    if (selfGrade) self.value = selfGrade
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    error.value = status === 410 ? 'This question has expired. Ask for a new one.' : errorMessage(e, 'Could not check the answer.')
  } finally {
    busy.value = false
  }
}
function toggle(i: number) {
  if (res.value) return
  multi.value = multi.value.includes(i) ? multi.value.filter((x) => x !== i) : [...multi.value, i]
}
const tone = (i: number) => {
  if (!res.value) return (props.question.type === 'single' ? single.value === i : multi.value.includes(i)) ? 'border-primary bg-primary/10' : 'hover:bg-muted/60'
  const picked = props.question.type === 'single' ? single.value === i : multi.value.includes(i)
  if (correct.value.has(i)) return 'border-primary bg-primary/10'
  return picked ? 'border-destructive bg-destructive/10' : 'opacity-60'
}
</script>

<template>
  <section class="flex flex-col gap-3 rounded-xl border bg-background p-3" aria-label="Practice question">
    <div class="text-sm font-medium">{{ question.prompt }}</div>

    <div v-if="question.type !== 'open'" class="flex flex-col gap-2" :role="question.type === 'single' ? 'radiogroup' : 'group'" :aria-label="question.prompt">
      <button
        v-for="(o, i) in question.options"
        :key="i"
        type="button"
        class="flex min-h-11 items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring"
        :class="tone(i)"
        :role="question.type === 'single' ? 'radio' : 'checkbox'"
        :aria-checked="question.type === 'single' ? single === i : multi.includes(i)"
        :disabled="!!res"
        @click="question.type === 'single' ? (single = i) : toggle(i)"
      >
        <span class="flex size-4 shrink-0 items-center justify-center border" :class="[question.type === 'single' ? 'rounded-full' : 'rounded-sm', (question.type === 'single' ? single === i : multi.includes(i)) ? 'border-primary bg-primary text-primary-foreground' : 'border-input']">
          <Check v-if="question.type === 'multi' && multi.includes(i)" class="size-3" aria-hidden="true" />
        </span>
        <span class="min-w-0 flex-1">{{ o }}</span>
        <Check v-if="res && correct.has(i)" class="size-4 shrink-0 text-primary" aria-label="Correct answer" />
        <X v-else-if="res && (question.type === 'single' ? single === i : multi.includes(i))" class="size-4 shrink-0 text-destructive" aria-label="Your wrong answer" />
      </button>
    </div>
    <ElfTextarea v-else v-model="text" auto-resize :rows="2" :disabled="!!res" placeholder="Type your answer" aria-label="Your answer" />

    <ElfButton v-if="!res" class="min-h-11 self-start" :loading="busy" :disabled="answer === null" @click="submit()">Check answer</ElfButton>

    <div v-if="error" class="text-sm text-destructive" role="alert">{{ error }}</div>

    <div v-if="res" class="flex flex-col gap-2 text-sm" aria-live="polite">
      <template v-if="res.selfGrade && !self">
        <p class="font-medium">Reference answer</p>
        <ClientOnly><ElfMarkdown :source="String(res.answer)" /></ClientOnly>
        <p class="text-muted-foreground">How did you do?</p>
        <div class="flex flex-wrap gap-2">
          <ElfButton variant="outline" class="min-h-11" @click="submit('correct')">Got it</ElfButton>
          <ElfButton variant="outline" class="min-h-11" @click="submit('partial')">Partly</ElfButton>
          <ElfButton variant="outline" class="min-h-11" @click="submit('incorrect')">Missed it</ElfButton>
        </div>
      </template>
      <template v-else>
        <p class="font-medium" :class="outcome === 'correct' ? 'text-primary' : outcome === 'incorrect' ? 'text-destructive' : ''">
          {{ outcome === 'correct' ? 'Correct' : outcome === 'partial' ? 'Partly right' : 'Not quite' }}
        </p>
        <p v-if="res.feedback" class="text-muted-foreground">{{ res.feedback }}</p>
        <div v-if="question.type === 'open'" class="text-muted-foreground"><ClientOnly><ElfMarkdown :source="String(res.answer)" /></ClientOnly></div>
        <div v-if="res.explanation" class="text-muted-foreground"><ClientOnly><ElfMarkdown :source="res.explanation" /></ClientOnly></div>
      </template>
    </div>
  </section>
</template>
